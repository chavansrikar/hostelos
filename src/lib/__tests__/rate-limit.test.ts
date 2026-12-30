import { describe, expect, it } from "vitest";
import {
  RATE_LIMITS,
  clientKeyFromRequest,
  consumeMemoryRateLimit,
  consumeRateLimit,
  hashRateLimitKey,
  rateLimitedBody,
  retryAfterSeconds,
} from "../rate-limit";

describe("in-memory fixed-window rate limiter", () => {
  it("allows up to the limit per fixed window and resets on the next boundary", () => {
    const bucket = `unit:memory:${Math.random()}`;
    const windowSeconds = 10;
    const base = 1_700_000_000_000; // aligned to a 10s boundary? compute via floor below
    const start = Math.floor(base / (windowSeconds * 1000)) * windowSeconds * 1000;
    const first = consumeMemoryRateLimit(bucket, 2, windowSeconds, start + 100);
    expect(first).toMatchObject({ allowed: true, remaining: 1, limit: 2 });
    expect(new Date(first.resetAt).getTime()).toBe(start + windowSeconds * 1000);
    expect(consumeMemoryRateLimit(bucket, 2, windowSeconds, start + 200)).toMatchObject({
      allowed: true,
      remaining: 0,
    });
    const denied = consumeMemoryRateLimit(bucket, 2, windowSeconds, start + 300);
    expect(denied).toMatchObject({ allowed: false, remaining: 0 });
    // Still denied later in the same window (rejected hits are not counted).
    expect(consumeMemoryRateLimit(bucket, 2, windowSeconds, start + 999).allowed).toBe(false);
    // Next window allows requests again.
    const next = consumeMemoryRateLimit(bucket, 2, windowSeconds, start + windowSeconds * 1000);
    expect(next).toMatchObject({ allowed: true, remaining: 1 });
  });

  it("keeps buckets independent", () => {
    const suffix = Math.random();
    expect(consumeMemoryRateLimit(`unit:a:${suffix}`, 1, 60, 1_000).allowed).toBe(true);
    expect(consumeMemoryRateLimit(`unit:a:${suffix}`, 1, 60, 2_000).allowed).toBe(false);
    expect(consumeMemoryRateLimit(`unit:b:${suffix}`, 1, 60, 2_000).allowed).toBe(true);
  });

  it("retryAfterSeconds rounds up to the window boundary with a 1s minimum", () => {
    const resetAt = new Date(10_000).toISOString();
    expect(retryAfterSeconds({ resetAt }, 1_000)).toBe(9);
    expect(retryAfterSeconds({ resetAt }, 9_999)).toBe(1);
    expect(retryAfterSeconds({ resetAt }, 10_000)).toBe(1);
    expect(retryAfterSeconds({ resetAt: "not-a-date" }, 10_000)).toBe(1);
  });
});

describe("consumeRateLimit", () => {
  it("falls back to the in-memory limiter when memoryOnly or no database is configured", async () => {
    const bucket = `unit:fallback:${Math.random()}`;
    const now = new Date(1_700_000_000_000);
    const first = await consumeRateLimit(bucket, 1, 60, { now, memoryOnly: true });
    expect(first.allowed).toBe(true);
    const second = await consumeRateLimit(bucket, 1, 60, { now, memoryOnly: true });
    expect(second.allowed).toBe(false);
    // No DATABASE_URL in the unit environment, so this also exercises the no-DB path.
    const third = await consumeRateLimit(`unit:nodb:${Math.random()}`, 5, 60, { now });
    expect(third.allowed).toBe(true);
  });
});

describe("rate limit helpers", () => {
  it("hashes bucket keys so raw IPs/emails/tokens are never stored", () => {
    const hashed = hashRateLimitKey("203.0.113.9");
    expect(hashed).toMatch(/^[0-9a-f]{32}$/);
    expect(hashed).not.toContain("203.0.113.9");
    expect(hashRateLimitKey("203.0.113.9")).toBe(hashed);
    expect(hashRateLimitKey("203.0.113.10")).not.toBe(hashed);
  });

  it("extracts the client IP from proxy headers with a local fallback", () => {
    const forwarded = new Request("http://localhost/api/issues", {
      headers: { "x-forwarded-for": "203.0.113.9, 10.0.0.1" },
    });
    expect(clientKeyFromRequest(forwarded)).toBe("203.0.113.9");
    const realIp = new Request("http://localhost/api/issues", { headers: { "x-real-ip": "198.51.100.7" } });
    expect(clientKeyFromRequest(realIp)).toBe("198.51.100.7");
    expect(clientKeyFromRequest(new Request("http://localhost/api/issues"))).toBe("local");
  });

  it("exposes documented limits and a rate-limited error body", () => {
    expect(RATE_LIMITS.integrationPerKey).toEqual({ limit: 120, windowSeconds: 60 });
    expect(RATE_LIMITS.issuesPerIp.limit).toBe(12);
    expect(rateLimitedBody("Slow down")).toEqual({
      ok: false,
      error: { code: "RATE_LIMITED", message: "Slow down" },
    });
  });
});
