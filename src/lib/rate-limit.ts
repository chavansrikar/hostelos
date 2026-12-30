import { createHash } from "node:crypto";
import { hasDatabase, withDbTimeout, withServiceDb } from "@/lib/db/client";

/**
 * Application rate limiting.
 *
 * When the Neon database is configured, `consumeRateLimit` uses the atomic
 * fixed-window RPC `public.consume_rate_limit` (migration 0017) so limits are
 * shared across every serverless instance. If the database is unavailable or
 * the RPC fails, it degrades to a per-instance in-memory fixed-window limiter
 * rather than failing closed and blocking legitimate traffic.
 */
export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  limit: number;
  resetAt: string;
}

export const RATE_LIMITS = {
  /** Public issue/suggestion/feedback submissions per client IP. */
  issuesPerIp: { limit: 12, windowSeconds: 60 },
  /** Integration API requests per key label (documented: 120/min). */
  integrationPerKey: { limit: 120, windowSeconds: 60 },
  /** Sign-in attempts per client IP (generous: campus NATs share one IP). */
  loginPerIp: { limit: 120, windowSeconds: 60 },
  /** Sign-in attempts per email address (paired with DB account lockout). */
  loginPerEmail: { limit: 10, windowSeconds: 60 },
  /** Mutating commands per session. */
  commandPerSession: { limit: 120, windowSeconds: 60 },
  /** Group companion search requests per session. */
  matesPerSession: { limit: 60, windowSeconds: 60 },
  /** Public issue status lookups per client IP (reference guessing speed bump). */
  statusLookupPerIp: { limit: 60, windowSeconds: 60 },
  /** Reporter follow-up submissions per client IP. */
  followupPerIp: { limit: 15, windowSeconds: 60 },
} as const;

/** Extracts the best-effort client IP from proxy headers (same as before). */
export function clientKeyFromRequest(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "local";
}

/** Stable, non-reversible key suffix so raw IPs/emails/tokens are never stored in rate-limit buckets. */
export function hashRateLimitKey(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 32);
}

interface MemoryWindow {
  hits: number;
  expiresAt: number;
}

const globalForRateLimit = globalThis as typeof globalThis & {
  __hostelosRateWindows?: Map<string, MemoryWindow>;
};

function memoryWindows(): Map<string, MemoryWindow> {
  if (!globalForRateLimit.__hostelosRateWindows) {
    globalForRateLimit.__hostelosRateWindows = new Map();
  }
  return globalForRateLimit.__hostelosRateWindows;
}

/** Synchronous per-instance fixed-window limiter (fallback and deterministic unit tests). */
export function consumeMemoryRateLimit(
  bucket: string,
  limit: number,
  windowSeconds: number,
  nowMs: number = Date.now(),
): RateLimitResult {
  const windowMs = windowSeconds * 1000;
  const windowStart = Math.floor(nowMs / windowMs) * windowMs;
  const resetMs = windowStart + windowMs;
  const key = `${bucket}:${windowStart}`;
  const map = memoryWindows();
  const existing = map.get(key);
  let hits = existing?.hits ?? 0;
  let allowed = false;
  if (hits < limit) {
    hits += 1;
    allowed = true;
    map.set(key, { hits, expiresAt: resetMs });
  }
  if (map.size > 1000) {
    for (const [k, v] of map) {
      if (v.expiresAt <= nowMs) map.delete(k);
    }
  }
  return {
    allowed,
    remaining: Math.max(limit - hits, 0),
    limit,
    resetAt: new Date(resetMs).toISOString(),
  };
}

function parseDistributedResult(data: unknown, limit: number): RateLimitResult | null {
  if (!data || typeof data !== "object") return null;
  const record = data as { allowed?: unknown; remaining?: unknown; limit?: unknown; resetAt?: unknown };
  if (typeof record.allowed !== "boolean") return null;
  const resetRaw = record.resetAt;
  const resetDate = typeof resetRaw === "string" ? new Date(resetRaw) : null;
  if (!resetDate || Number.isNaN(resetDate.getTime())) return null;
  const remaining = typeof record.remaining === "number" && Number.isFinite(record.remaining) ? record.remaining : 0;
  const resultLimit = typeof record.limit === "number" && Number.isFinite(record.limit) ? record.limit : limit;
  return {
    allowed: record.allowed,
    remaining: Math.max(0, Math.floor(remaining)),
    limit: resultLimit,
    resetAt: resetDate.toISOString(),
  };
}

export interface ConsumeRateLimitOptions {
  now?: Date;
  /** Skip the database and use the in-memory limiter (tests / local demo). */
  memoryOnly?: boolean;
  timeoutMs?: number;
}

/** Consumes one hit for `bucket`; never throws (falls back to the in-memory limiter). */
export async function consumeRateLimit(
  bucket: string,
  limit: number,
  windowSeconds: number,
  options: ConsumeRateLimitOptions = {},
): Promise<RateLimitResult> {
  const now = options.now ?? new Date();
  if (options.memoryOnly || !hasDatabase()) {
    return consumeMemoryRateLimit(bucket, limit, windowSeconds, now.getTime());
  }
  try {
    const data = await withDbTimeout(
      withServiceDb(async (client) => {
        const { rows } = await client.query<{ data: unknown }>(
          "select public.consume_rate_limit($1, $2, $3, $4) as data",
          [bucket, limit, windowSeconds, now.toISOString()],
        );
        return rows[0]?.data ?? null;
      }),
      options.timeoutMs ?? 2500,
    );
    const parsed = parseDistributedResult(data, limit);
    if (parsed) return parsed;
    console.warn("[rate-limit] unexpected consume_rate_limit payload; using in-memory limiter");
  } catch (error) {
    console.warn(
      "[rate-limit] distributed limiter unavailable; using in-memory limiter:",
      error instanceof Error ? error.message : "unknown error",
    );
  }
  return consumeMemoryRateLimit(bucket, limit, windowSeconds, now.getTime());
}

/** Seconds until the current window resets (minimum 1). */
export function retryAfterSeconds(result: Pick<RateLimitResult, "resetAt">, nowMs: number = Date.now()): number {
  const resetMs = new Date(result.resetAt).getTime();
  if (!Number.isFinite(resetMs)) return 1;
  return Math.max(1, Math.ceil((resetMs - nowMs) / 1000));
}

/** Converts a denied rate-limit result into a standard 429 JSON payload. */
export function rateLimitedBody(message: string): { ok: false; error: { code: "RATE_LIMITED"; message: string } } {
  return { ok: false, error: { code: "RATE_LIMITED", message } };
}
