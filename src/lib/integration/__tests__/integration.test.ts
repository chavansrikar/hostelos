import { describe, expect, it } from "vitest";
import { authenticateIntegrationRequest, hasIntegrationKeys, parseIntegrationKeys } from "../keys";
import { allowIntegrationRequest } from "../rate-limit";
import {
  integrationRequestsQuerySchema,
  integrationStudentsQuerySchema,
  searchParamsToObject,
} from "../validation";

const KEY_ONE = "0123456789abcdef0123456789abcdef";
const KEY_TWO = "fedcba9876543210fedcba9876543210";
const ENV = `primary=${KEY_ONE}, secondary=${KEY_TWO}`;

function request(headers: Record<string, string> = {}): Request {
  return new Request("http://localhost/api/v1/integration/students", { headers });
}

describe("integration API keys", () => {
  it("parses labeled and raw keys and ignores weak entries", () => {
    const keys = parseIntegrationKeys(`alpha=${KEY_ONE}, short, beta=${KEY_TWO}, ${KEY_ONE}`);
    expect(keys).toEqual([
      { label: "alpha", secret: KEY_ONE },
      { label: "beta", secret: KEY_TWO },
    ]);
    expect(parseIntegrationKeys("raw-key-with-enough-length")).toEqual([
      { label: "key-1", secret: "raw-key-with-enough-length" },
    ]);
    expect(parseIntegrationKeys("")).toEqual([]);
    expect(parseIntegrationKeys(undefined)).toEqual([]);
    expect(parseIntegrationKeys("too-short,also=short")).toEqual([]);
  });

  it("reports whether usable keys are configured", () => {
    expect(hasIntegrationKeys(undefined)).toBe(false);
    expect(hasIntegrationKeys("short")).toBe(false);
    expect(hasIntegrationKeys(ENV)).toBe(true);
  });

  it("returns 503 when the integration API is not configured", () => {
    const result = authenticateIntegrationRequest(request({ authorization: `Bearer ${KEY_ONE}` }), "");
    expect(result).toMatchObject({ ok: false, status: 503, code: "INTEGRATION_DISABLED" });
  });

  it("rejects missing and invalid credentials with 401", () => {
    expect(authenticateIntegrationRequest(request(), ENV)).toMatchObject({
      ok: false,
      status: 401,
      code: "NOT_AUTHENTICATED",
    });
    expect(
      authenticateIntegrationRequest(request({ authorization: "Bearer wrong-key-000000000000" }), ENV),
    ).toMatchObject({ ok: false, status: 401, code: "NOT_AUTHENTICATED" });
    expect(
      authenticateIntegrationRequest(request({ authorization: "Basic abc" }), ENV),
    ).toMatchObject({ ok: false, status: 401, code: "NOT_AUTHENTICATED" });
  });

  it("accepts Bearer and x-api-key headers for any configured key", () => {
    const bearer = authenticateIntegrationRequest(request({ authorization: `bearer   ${KEY_TWO}  ` }), ENV);
    expect(bearer.ok).toBe(true);
    if (bearer.ok) expect(bearer.key.label).toBe("secondary");

    const header = authenticateIntegrationRequest(request({ "x-api-key": KEY_ONE }), ENV);
    expect(header.ok).toBe(true);
    if (header.ok) expect(header.key.label).toBe("primary");
  });
});

describe("integration rate limiter", () => {
  it("allows up to the limit per identity and resets after the window", () => {
    const identity = "rate-identity-test";
    expect(allowIntegrationRequest(identity, 2, 1000, 100)).toBe(true);
    expect(allowIntegrationRequest(identity, 2, 1000, 200)).toBe(true);
    expect(allowIntegrationRequest(identity, 2, 1000, 300)).toBe(false);
    expect(allowIntegrationRequest("other-identity", 2, 1000, 300)).toBe(true);
    expect(allowIntegrationRequest(identity, 2, 1000, 1300)).toBe(true);
  });
});

describe("integration query validation", () => {
  it("converts URL search params and drops empty values", () => {
    const url = new URL("http://localhost/api/v1/integration/students?q=ananya&status=&limit=10");
    expect(searchParamsToObject(url)).toEqual({ q: "ananya", limit: "10" });
  });

  it("applies defaults and validates students filters", () => {
    const parsed = integrationStudentsQuerySchema.parse({});
    expect(parsed).toEqual({ limit: 100, offset: 0 });
    const filtered = integrationStudentsQuerySchema.parse({
      q: "  ananya ",
      hostelId: "b1000000-0000-4000-8000-000000000031",
      status: "active",
      limit: "25",
      offset: "5",
    });
    expect(filtered).toMatchObject({ q: "ananya", status: "active", limit: 25, offset: 5 });
    expect(integrationStudentsQuerySchema.safeParse({ status: "archived" }).success).toBe(false);
    expect(integrationStudentsQuerySchema.safeParse({ limit: "0" }).success).toBe(false);
    expect(integrationStudentsQuerySchema.safeParse({ limit: "501" }).success).toBe(false);
    expect(integrationStudentsQuerySchema.safeParse({ offset: "-1" }).success).toBe(false);
    expect(integrationStudentsQuerySchema.safeParse({ hostelId: "nope" }).success).toBe(false);
  });

  it("validates request filters including state and date range", () => {
    expect(integrationRequestsQuerySchema.parse({}).limit).toBe(100);
    const parsed = integrationRequestsQuerySchema.parse({
      state: "pending",
      from: "2026-12-01T00:00:00.000Z",
      to: "2026-12-31T23:59:59.000Z",
    });
    expect(parsed.state).toBe("PENDING");
    expect(parsed.from).toBe("2026-12-01T00:00:00.000Z");
    expect(integrationRequestsQuerySchema.safeParse({ state: "UNKNOWN" }).success).toBe(false);
    expect(integrationRequestsQuerySchema.safeParse({ from: "not-a-date" }).success).toBe(false);
    expect(
      integrationRequestsQuerySchema.safeParse({
        from: "2026-12-31T00:00:00.000Z",
        to: "2026-12-01T00:00:00.000Z",
      }).success,
    ).toBe(false);
  });
});
