import { expect, test } from "@playwright/test";
import { gotoReady, loginAsDemo } from "./helpers";

test.describe("Production hardening", () => {
  test("pages and API routes send security headers and hide the framework banner", async ({ request }) => {
    for (const path of ["/", "/login", "/api/health"]) {
      const response = await request.get(path);
      expect(response.status(), `${path} status`).toBeLessThan(400);
      const headers = response.headers();
      const csp = headers["content-security-policy"] ?? "";
      expect(csp, `${path} CSP`).toContain("default-src 'self'");
      expect(csp).toContain("object-src 'none'");
      expect(csp).toContain("frame-ancestors 'none'");
      expect(csp).toContain("base-uri 'self'");
      expect(csp).toContain("form-action 'self'");
      expect(headers["x-content-type-options"]).toBe("nosniff");
      expect(headers["x-frame-options"]).toBe("DENY");
      expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
      expect(headers["permissions-policy"]).toContain("geolocation=(self)");
      expect(headers["permissions-policy"]).toContain("payment=()");
      expect(headers["cross-origin-opener-policy"]).toBe("same-origin");
      expect(headers["x-powered-by"]).toBeUndefined();
    }
  });

  test("sync indicator reflects browser offline/online events", async ({ page }) => {
    await gotoReady(page, "/login");
    await loginAsDemo(page, "student");
    await expect(page.getByTestId("sync-state")).toHaveAttribute("data-online", "true");

    await page.evaluate(() => window.dispatchEvent(new Event("offline")));
    const indicator = page.getByTestId("sync-state");
    await expect(indicator).toHaveAttribute("data-online", "false");
    await expect(indicator).toContainText("Offline");

    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect(indicator).toHaveAttribute("data-online", "true");
  });
});
