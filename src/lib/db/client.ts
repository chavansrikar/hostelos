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

/**
 * Neon Postgres access layer.
 *
 * Uses a TCP `pg` pool against the Neon pooled connection string. The Pool is
 * cached on `globalThis` so warm serverless instances (and the local
 * `next start` server) reuse already-authenticated connections instead of
 * paying a fresh TLS handshake on every request. TCP keep-alive plus the
 * pool's idle recycling avoid stale half-closed WebSocket sessions on
 * long-lived instances; `allowExitOnIdle` keeps short-lived scripts and
 * lambdas from hanging once their work is done.
 *
 * Queries that serve user data run inside `withUserContext` / `withSessionContext`
 * (`SET LOCAL ROLE authenticated` + JWT claim settings), so RLS and
 * SECURITY DEFINER RPCs enforce authorization exactly like the SQL test suites.
 */

export function hasDatabase(): boolean {
  return typeof process.env.DATABASE_URL === "string" && process.env.DATABASE_URL.trim().length > 0;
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
    max: 4,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 20_000,
    keepAlive: true,
    allowExitOnIdle: true,
  });
  // Prevent unhandled 'error' events from crashing the runtime.
  pool.on("error", () => {});
  globalForPool.__hostelosPool = { url, pool };
  return pool;
}

/** Run `fn` with the database-owner connection (bypasses RLS; auth/seed only). */
export async function withServiceDb<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const pool = getPool();
  const client = await pool.connect();
  try {
    return await fn(client);
  } finally {
    client.release();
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
