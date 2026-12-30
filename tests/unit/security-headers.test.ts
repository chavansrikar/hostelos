import { describe, expect, it } from "vitest";
import nextConfig, { buildSecurityHeaders } from "../../next.config";

function headerMap(nodeEnv: string): Map<string, string> {
  return new Map(buildSecurityHeaders(nodeEnv).map((h) => [h.key.toLowerCase(), h.value]));
}

describe("security headers", () => {
  it("production headers include strict CSP, HSTS and defensive headers", () => {
    const headers = headerMap("production");
    const csp = headers.get("content-security-policy") ?? "";
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self' 'unsafe-inline'");
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("upgrade-insecure-requests");
    expect(csp).not.toContain("ws:");
    expect(headers.get("x-content-type-options")).toBe("nosniff");
    expect(headers.get("x-frame-options")).toBe("DENY");
    expect(headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
    expect(headers.get("permissions-policy")).toContain("geolocation=(self)");
    expect(headers.get("permissions-policy")).toContain("camera=(self)");
    expect(headers.get("permissions-policy")).toContain("payment=()");
    expect(headers.get("strict-transport-security")).toContain("max-age=63072000");
    expect(headers.get("cross-origin-opener-policy")).toBe("same-origin");
  });

  it("development headers permit eval and HMR websockets but omit HSTS/upgrade", () => {
    const headers = headerMap("development");
    const csp = headers.get("content-security-policy") ?? "";
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).toContain("connect-src 'self' ws: wss:");
    expect(csp).not.toContain("upgrade-insecure-requests");
    expect(headers.has("strict-transport-security")).toBe(false);
    expect(headers.get("x-frame-options")).toBe("DENY");
  });

  it("next.config applies the headers to every route with poweredByHeader disabled", async () => {
    expect(nextConfig.poweredByHeader).toBe(false);
    expect(typeof nextConfig.headers).toBe("function");
    const rules = await nextConfig.headers!();
    const globalRule = rules.find((rule) => rule.source === "/(.*)");
    expect(globalRule).toBeTruthy();
    const keys = new Set(globalRule!.headers.map((h) => h.key));
    expect(keys.has("Content-Security-Policy")).toBe(true);
    expect(keys.has("X-Content-Type-Options")).toBe(true);
    expect(keys.has("X-Frame-Options")).toBe(true);
    expect(keys.has("Referrer-Policy")).toBe(true);
    expect(keys.has("Permissions-Policy")).toBe(true);

    // The service worker is always revalidated and may control the whole origin.
    const swRule = rules.find((rule) => rule.source === "/sw.js");
    expect(swRule).toBeTruthy();
    const swHeaders = new Map(swRule!.headers.map((h) => [h.key, h.value]));
    expect(swHeaders.get("Cache-Control")).toContain("no-store");
    expect(swHeaders.get("Service-Worker-Allowed")).toBe("/");
  });
});
