import net from "node:net";
import { Pool, type PoolClient } from "pg";

/**
 * Node's happy-eyeballs auto-selection aborts each address attempt after 500ms
 * by default. Neon's pooler can need a TCP retransmit (~1s) before accepting,
 * so every IPv4 attempt was cut short and connections failed with ETIMEDOUT
 * while `psql` (no 500ms cap) connected fine. Give each attempt enough time to
 * complete its handshake; IPv6-unreachable results still fail over instantly.
 */
function tuneNetworking(): void {
  const setAttemptTimeout = (net as unknown as { setDefaultAutoSelectFamilyAttemptTimeout?: (ms: number) => void })
    .setDefaultAutoSelectFamilyAttemptTimeout;
  if (typeof setAttemptTimeout === "function") {
    try {
      setAttemptTimeout(3_000);
    } catch {
      // Older Node runtime: keep defaults.
    }
  }
}

/** Pool limits tuned for serverless instances talking to Neon's PgBouncer pooler. */
export const DB_POOL_CONFIG = {
  /** Small per-instance pool; Vercel scales horizontally and Neon's pooler multiplexes. */
  max: 5,
  idleTimeoutMillis: 15_000,
  connectionTimeoutMillis: 10_000,
  query_timeout: 15_000,
  statement_timeout: 12_000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10_000,
  allowExitOnIdle: true,
  application_name: "hostelos",
} as const;

/**
 * Neon Postgres access layer.
 *
 * Uses a TCP `pg` pool against the Neon pooled connection string. The Pool is
 * cached on `globalThis` so warm serverless instances (and the local
 * `next start` server) reuse already-authenticated connections instead of
 * paying a fresh TLS handshake on every request. TCP keep-alive plus the
 * pool's idle recycling avoid stale half-closed connections on long-lived
 * instances; `allowExitOnIdle` keeps short-lived scripts and lambdas from
 * hanging once their work is done, and bounded query/statement timeouts stop
 * a slow database from pinning a function until the platform kills it.
 *
 * Transient network/pooler failures are retried at the connection-acquire
 * step and via `withDbRetry` for read-only endpoints. Writes are never
 * auto-retried here (RPCs stay atomic; client-generated UUIDs reconcile
 * retried UI commands through `apply_client_id`).
 *
 * Queries that serve user data run inside `withUserContext` / `withSessionContext`
 * (`SET LOCAL ROLE authenticated` + JWT claim settings), so RLS and
 * SECURITY DEFINER RPCs enforce authorization exactly like the SQL test suites.
 */

export function hasDatabase(): boolean {
  return typeof process.env.DATABASE_URL === "string" && process.env.DATABASE_URL.trim().length > 0;
}

/**
 * Bounded readiness probe for health endpoints: returns true only when a
 * trivial query settles within `timeoutMs`. A hung pool/connection therefore
 * degrades to 503 instead of pinning the serverless function open.
 */
export async function checkDatabaseHealth(timeoutMs = 2500): Promise<boolean> {
  try {
    await withDbTimeout(
      withServiceDb((client) => client.query("select 1")),
      timeoutMs,
    );
    return true;
  } catch (error) {
    const code = errorCode(error) ?? (error instanceof Error ? error.message : "UNKNOWN");
    console.error(`[db] health check failed (${code})`);
    return false;
  }
}

type PoolCache = { url: string; pool: Pool };
const globalForPool = globalThis as typeof globalThis & { __hostelosPool?: PoolCache };

function getPool(): Pool {
  const url = process.env.DATABASE_URL?.trim() ?? "";
  if (!url) throw new Error("DATABASE_URL is not configured");
  const cached = globalForPool.__hostelosPool;
  if (cached && cached.url === url) return cached.pool;
  tuneNetworking();
  const pool = new Pool({
    connectionString: url,
    ...DB_POOL_CONFIG,
  });
  // Idle-client errors must never crash the process (e.g. pooler recycling a connection).
  pool.on("error", (error) => {
    const code = (error as { code?: string } | null)?.code ?? "UNKNOWN";
    console.error(`[db] idle pool client error (${code})`);
  });
  globalForPool.__hostelosPool = { url, pool };
  return pool;
}

const TRANSIENT_NODE_CODES = new Set([
  "ECONNRESET",
  "ECONNREFUSED",
  "ECONNABORTED",
  "ETIMEDOUT",
  "EPIPE",
  "ENOTFOUND",
  "EAI_AGAIN",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_SOCKET",
]);

const TRANSIENT_PG_CODES = new Set([
  "08000", // connection exception
  "08001", // sqlclient unable to establish connection
  "08003", // connection does not exist
  "08004", // server rejected connection
  "08006", // connection failure
  "08007", // transaction resolution unknown
  "40001", // serialization failure
  "40P01", // deadlock detected
  "53300", // too many connections
  "53400", // configuration limit exceeded
  "57P01", // admin shutdown
  "57P02", // crash shutdown
  "57P03", // cannot connect now
]);

function errorCode(error: unknown): string | undefined {
  if (!error || typeof error !== "object") return undefined;
  const record = error as { code?: unknown; cause?: unknown };
  if (typeof record.code === "string") return record.code;
  if (record.cause && typeof record.cause === "object") {
    const causeCode = (record.cause as { code?: unknown }).code;
    if (typeof causeCode === "string") return causeCode;
  }
  return undefined;
}

/** True for transient connection/pooler/retryable PostgreSQL failures. */
export function isTransientDbError(error: unknown): boolean {
  const code = errorCode(error);
  if (code && (TRANSIENT_NODE_CODES.has(code) || TRANSIENT_PG_CODES.has(code))) return true;
  if (error instanceof Error) {
    return /connection terminated|timeout exceeded when trying to connect|client has encountered a connection error/i.test(
      error.message,
    );
  }
  return false;
}

/** Exponential backoff with jitter (ms) for transient DB retries. */
export function retryDelayMs(attempt: number, baseDelayMs = 150, random: () => number = Math.random): number {
  const exponential = baseDelayMs * 2 ** Math.max(0, attempt);
  return Math.min(2_000, exponential) + Math.floor(random() * Math.min(100, exponential / 2 + 1));
}

export interface DbRetryOptions {
  /** Number of retries after the first attempt (default 2). */
  retries?: number;
  baseDelayMs?: number;
  /** Injectable for deterministic unit tests. */
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
  onRetry?: (attempt: number, error: unknown) => void;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Runs an idempotent/read-only database operation with bounded exponential
 * backoff on transient connectivity failures. Never use around writes unless
 * the caller is idempotent by design.
 */
export async function withDbRetry<T>(operation: () => Promise<T>, options: DbRetryOptions = {}): Promise<T> {
  const retries = options.retries ?? 2;
  const baseDelayMs = options.baseDelayMs ?? 150;
  const sleep = options.sleep ?? defaultSleep;
  const random = options.random ?? Math.random;
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt >= retries || !isTransientDbError(error)) throw error;
      options.onRetry?.(attempt, error);
      await sleep(retryDelayMs(attempt, baseDelayMs, random));
    }
  }
  throw lastError;
}

/** Rejects if `promise` does not settle within `ms` (the losing query is left to finish/discard safely). */
export async function withDbTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("DB_TIMEOUT")), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function acquireClient(): Promise<PoolClient> {
  const pool = getPool();
  // Acquiring a connection is safe to retry — no query has run yet.
  return withDbRetry(() => pool.connect(), { retries: 1, baseDelayMs: 120 });
}

/** Run `fn` with the database-owner connection (bypasses RLS; auth/seed only). */
export async function withServiceDb<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await acquireClient();
  let failure: unknown;
  try {
    return await fn(client);
  } catch (error) {
    failure = error;
    throw error;
  } finally {
    // Destroy broken connections instead of returning them to the pool.
    client.release(isTransientDbError(failure) ? (failure as Error) : undefined);
  }
}

/** Run `fn` inside a single database-owner transaction. */
export async function withServiceTx<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  return withServiceDb(async (client) => {
    await client.query("begin");
    try {
      const result = await fn(client);
      await client.query("commit");
      return result;
    } catch (error) {
      await client.query("rollback").catch(() => {});
      throw error;
    }
  });
}

/**
 * Run `fn` inside a transaction as `service_role` (trusted server-side
 * integrations only; keys are verified before entering this context).
 */
export async function withServiceRoleContext<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  return withServiceDb(async (client) => {
    await client.query("begin");
    try {
      await client.query("select set_config('role', 'service_role', true)");
      const result = await fn(client);
      await client.query("commit");
      return result;
    } catch (error) {
      await client.query("rollback").catch(() => {});
      throw error;
    }
  });
}

/**
 * Run `fn` inside a transaction as `authenticated` with the given profile as
 * the JWT subject. Everything inside is subject to RLS and RPC authz checks.
 */
export async function withUserContext<T>(
  profileId: string,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  return withServiceDb(async (client) => {
    await client.query("begin");
    try {
      await client.query("select set_config('role', 'authenticated', true)");
      await client.query(
        `select set_config('request.jwt.claim.sub', $1, true),
                set_config('request.jwt.claims', $2, true)`,
        [profileId, JSON.stringify({ sub: profileId, role: "authenticated" })],
      );
      const result = await fn(client);
      await client.query("commit");
      return result;
    } catch (error) {
      await client.query("rollback").catch(() => {});
      throw error;
    }
  });
}
