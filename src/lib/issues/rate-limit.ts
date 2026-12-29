/**
 * Best-effort in-memory rate limiter for public issue submissions. Works per
 * warm server instance (Vercel lambdas / local server); it is a spam speed
 * bump, not a global quota. The database still validates every field.
 */
interface RateBucket {
  hits: number[];
}

const globalForLimiter = globalThis as typeof globalThis & { __hostelosIssueBuckets?: Map<string, RateBucket> };

function buckets(): Map<string, RateBucket> {
  if (!globalForLimiter.__hostelosIssueBuckets) globalForLimiter.__hostelosIssueBuckets = new Map();
  return globalForLimiter.__hostelosIssueBuckets;
}

export function clientKeyFromRequest(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "local";
}

/** Returns true when the caller is within the rolling window allowance. */
export function allowIssueSubmission(
  key: string,
  limit = 12,
  windowMs = 60_000,
  now: number = Date.now(),
): boolean {
  const map = buckets();
  const cutoff = now - windowMs;
  const bucket = map.get(key) ?? { hits: [] };
  bucket.hits = bucket.hits.filter((t) => t > cutoff);
  if (bucket.hits.length >= limit) {
    map.set(key, bucket);
    return false;
  }
  bucket.hits.push(now);
  map.set(key, bucket);
  // Opportunistically drop stale keys so the map cannot grow without bound.
  if (map.size > 500) {
    for (const [k, v] of map) {
      if (v.hits.length === 0 || v.hits[v.hits.length - 1] <= cutoff) map.delete(k);
    }
  }
  return true;
}
