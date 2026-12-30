import { describe, expect, it } from "vitest";
import { isTransientDbError, retryDelayMs, withDbRetry, withDbTimeout } from "../client";

function pgError(code: string, message = "db error"): Error & { code: string } {
  return Object.assign(new Error(message), { code });
}

describe("transient database error classification", () => {
  it("recognizes Node network codes, nested causes, and transient PG codes", () => {
    expect(isTransientDbError(pgError("ECONNRESET"))).toBe(true);
    expect(isTransientDbError(pgError("ETIMEDOUT"))).toBe(true);
    expect(isTransientDbError({ cause: { code: "ECONNREFUSED" } })).toBe(true);
    expect(isTransientDbError(pgError("08006"))).toBe(true);
    expect(isTransientDbError(pgError("40001"))).toBe(true);
    expect(isTransientDbError(pgError("40P01"))).toBe(true);
    expect(isTransientDbError(pgError("53300"))).toBe(true);
    expect(isTransientDbError(pgError("57P01"))).toBe(true);
    expect(isTransientDbError(new Error("Connection terminated unexpectedly"))).toBe(true);
    expect(isTransientDbError(new Error("timeout exceeded when trying to connect"))).toBe(true);
  });

  it("does not classify business/validation errors as transient", () => {
    expect(isTransientDbError(pgError("23505", "duplicate key"))).toBe(false);
    expect(isTransientDbError(pgError("P0001", "FORBIDDEN: nope"))).toBe(false);
    expect(isTransientDbError(new Error("syntax error"))).toBe(false);
    expect(isTransientDbError(null)).toBe(false);
    expect(isTransientDbError("boom")).toBe(false);
  });
});

describe("retryDelayMs", () => {
  it("grows exponentially with jitter and caps at 2s", () => {
    expect(retryDelayMs(0, 150, () => 0)).toBe(150);
    expect(retryDelayMs(1, 150, () => 0)).toBe(300);
    expect(retryDelayMs(2, 150, () => 0)).toBe(600);
    expect(retryDelayMs(10, 150, () => 0)).toBe(2_000);
    expect(retryDelayMs(0, 150, () => 0.999)).toBeLessThanOrEqual(2_000);
    expect(retryDelayMs(0, 150, () => 0.999)).toBeGreaterThan(150);
  });
});

describe("withDbRetry", () => {
  it("retries transient failures with backoff and returns the successful result", async () => {
    let attempts = 0;
    const sleeps: number[] = [];
    const result = await withDbRetry(
      async () => {
        attempts += 1;
        if (attempts < 3) throw pgError("ECONNRESET");
        return "ok";
      },
      { retries: 2, sleep: async (ms) => void sleeps.push(ms), random: () => 0 },
    );
    expect(result).toBe("ok");
    expect(attempts).toBe(3);
    expect(sleeps).toEqual([150, 300]);
  });

  it("does not retry non-transient errors", async () => {
    let attempts = 0;
    await expect(
      withDbRetry(
        async () => {
          attempts += 1;
          throw pgError("23505", "duplicate");
        },
        { retries: 3, sleep: async () => {} },
      ),
    ).rejects.toMatchObject({ code: "23505" });
    expect(attempts).toBe(1);
  });

  it("rethrows the last transient error after exhausting retries", async () => {
    let attempts = 0;
    await expect(
      withDbRetry(
        async () => {
          attempts += 1;
          throw pgError("ETIMEDOUT");
        },
        { retries: 1, sleep: async () => {}, random: () => 0 },
      ),
    ).rejects.toMatchObject({ code: "ETIMEDOUT" });
    expect(attempts).toBe(2);
  });
});

describe("withDbTimeout", () => {
  it("resolves when the operation completes in time", async () => {
    await expect(withDbTimeout(Promise.resolve(42), 100)).resolves.toBe(42);
  });

  it("rejects with DB_TIMEOUT when the operation hangs", async () => {
    let resolveLate: (value: string) => void = () => {};
    const hanging = new Promise<string>((resolve) => {
      resolveLate = resolve;
    });
    await expect(withDbTimeout(hanging, 5)).rejects.toThrow("DB_TIMEOUT");
    resolveLate("late");
  });
});
