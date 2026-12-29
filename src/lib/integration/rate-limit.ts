/**
 * Best-effort in-memory rate limiter for integration API keys. Works per warm
 * server instance (Vercel lambda / local server) and buckets by key label.
 */
interface RateBucket {
  hits: number[];
}

const globalForIntegrationLimiter = globalThis as typeof globalThis & {
  __hostelosIntegrationBuckets?: Map<string, RateBucket>;
};

function buckets(): Map<string, RateBucket> {
  if (!globalForIntegrationLimiter.__hostelosIntegrationBuckets) {
    globalForIntegrationLimiter.__hostelosIntegrationBuckets = new Map();
  }
  return globalForIntegrationLimiter.__hostelosIntegrationBuckets;
}

/** Returns true when the key label is within the rolling window allowance. */
export function allowIntegrationRequest(
  identity: string,
  limit = 120,
  windowMs = 60_000,
  now: number = Date.now(),
): boolean {
  const map = buckets();
  const cutoff = now - windowMs;
  const bucket = map.get(identity) ?? { hits: [] };
  bucket.hits = bucket.hits.filter((t) => t > cutoff);
  if (bucket.hits.length >= limit) {
    map.set(identity, bucket);
    return false;
  }
  bucket.hits.push(now);
  map.set(identity, bucket);
  if (map.size > 200) {
    for (const [k, v] of map) {
      if (v.hits.length === 0 || v.hits[v.hits.length - 1] <= cutoff) map.delete(k);
    }
  }
  return true;
}
