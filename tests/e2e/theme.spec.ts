import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { gotoReady, loginAsDemo } from "./helpers";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

test.describe("ACE campus theme & persisted appearance", () => {
  test("defaults to the light ACE theme, shows real campus details, and persists night mode", async ({ page }) => {
    await gotoReady(page, "/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");

    // Real ACE campus details and official website are present.
    await expect(page.getByTestId("ace-notice-strip")).toContainText("Ankushapur");
    await expect(page.getByTestId("ace-campus-chip")).toContainText("ACE Engineering College");
    const campus = page.getByTestId("ace-campus-section");
    await expect(campus).toContainText("admissions@aceec.ac.in");
    await expect(campus).toContainText("+91 8712225044");
    await expect(campus).toContainText("10-acre campus");
    await expect(campus).toContainText("5,130 students");
    await expect(campus).toContainText("Monday–Saturday");
    await expect(page.getByTestId("ace-official-link")).toHaveAttribute("href", "https://www.aceec.ac.in/");
    await expect(page.getByTestId("ace-campus-footer")).toContainText("Telangana – 501301");

    // Toggle to night mode → persisted in localStorage and across reloads.
    await page.getByTestId("theme-toggle").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(await page.evaluate(() => window.localStorage.getItem("hostelos.theme.v1"))).toBe("dark");

    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.getByTestId("theme-toggle")).toHaveAttribute("aria-pressed", "true");

    // Toggle back to day mode.
    await page.getByTestId("theme-toggle").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    expect(await page.evaluate(() => window.localStorage.getItem("hostelos.theme.v1"))).toBe("light");
  });

  test("theme choice carries across public pages and is controllable from preferences", async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem("hostelos.theme.v1", "dark"));
    await gotoReady(page, "/login");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.getByTestId("ace-notice-strip")).toContainText("ACE Engineering College");
    await expect(page.getByTestId("ace-campus-footer")).toContainText("admissions@aceec.ac.in");

    await gotoReady(page, "/report");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await gotoReady(page, "/updates");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  });

  test("owner shell theme toggle persists across navigation and preferences reflects it", async ({ page }) => {
    await loginAsDemo(page, "owner");
    await page.getByTestId("theme-toggle").first().click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await gotoReady(page, "/owner/issues");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    await page.getByTestId("open-preferences").first().click();
    await expect(page.getByTestId("pref-theme-dark")).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("pref-theme-light").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.getByTestId("pref-theme-light")).toHaveAttribute("aria-pressed", "true");
  });

  test("landing omits the Warden preview card and all preview tiles, keeps ACE header branding and hostel building mark", async ({ page }) => {
    await gotoReady(page, "/");
    await expect(page.getByTestId("ace-notice-strip")).toContainText("ACE Engineering College");
    const brand = page.locator("header").getByRole("link", { name: "HOSTELOS" });
    await expect(brand).toBeVisible();
    // Hostel building mark (dome + roof + balcony + double doors) replaced the old door glyph.
    await expect(brand.locator("svg:visible").first()).toBeVisible();
    await expect(brand.locator("path[d^='M13 10.4']").first()).toBeAttached();
    const aceLogo = page.locator("header").getByTestId("ace-header-logo");
    await expect(aceLogo).toBeVisible();
    await expect(aceLogo).toHaveAttribute("alt", "ACE Engineering College, Ankushapur");
    await expect(aceLogo).toHaveAttribute("src", "/ace-logo.svg");
    await expect
      .poll(() => aceLogo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
      .toBe(true);
    await expect(page.getByRole("heading", { name: "Warden Easy Mode" })).toHaveCount(0);
    await expect(page.getByText("Warden Easy Mode", { exact: true })).toHaveCount(0);
    await expect(page.getByTestId("landing-small-boxes")).toHaveCount(0);
    await expect(page.getByText("Students Going Out", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Students Coming Back", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Students Currently Outside", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Help / Voice Assistant", { exact: true })).toHaveCount(0);
    // Refined landing: single demo pill on the compact notice card, three role cards, no duplicate CTA band.
    await expect(page.getByTestId("demo-pill")).toBeVisible();
    await expect(page.getByTestId("demo-banner")).toHaveCount(0);
    await expect(page.locator("#roles article")).toHaveCount(3);
    await expect(page.getByTestId("landing-cta-login")).toHaveCount(0);
  });

  test("night mode public pages pass axe WCAG 2.1 A/AA (serious/critical)", async ({ page }) => {
    test.slow();
    await page.addInitScript(() => window.localStorage.setItem("hostelos.theme.v1", "dark"));
    for (const path of ["/", "/login", "/report", "/feedback", "/updates"]) {
      await gotoReady(page, path);
      await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
      const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
      const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      if (serious.length > 0) {
        console.log(
          `[axe dark ${path}]`,
          JSON.stringify(
            serious.map((v) => ({
              id: v.id,
              impact: v.impact,
              nodes: v.nodes.slice(0, 3).map((n) => n.target.join(" ")),
            })),
            null,
            2,
          ),
        );
      }
      expect(serious, `serious/critical axe violations on dark ${path}`).toEqual([]);
    }
  });
});
