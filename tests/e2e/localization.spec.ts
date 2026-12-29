import { expect, test } from "@playwright/test";
import { gotoReady, loginAsDemo } from "./helpers";

const TELUGU = /[\u0C00-\u0C7F]/;
const DEVANAGARI = /[\u0900-\u097F]/;

async function expectNoHorizontalOverflow(page: import("@playwright/test").Page) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth + 1);
}

test.describe("Localization typography & layout (te/hi)", () => {
  test("landing renders Telugu and Hindi with Indic typography and no overflow at 360px", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await gotoReady(page, "/");
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toBeVisible();

    for (const [code, script] of [
      ["te", TELUGU],
      ["hi", DEVANAGARI],
    ] as const) {
      await page.getByTestId(`lang-${code}`).click();
      await expect(page.locator("html")).toHaveAttribute("lang", code);
      await expect(heading).toContainText(script);

      const styles = await page.evaluate(() => {
        const body = getComputedStyle(document.body);
        const h1 = getComputedStyle(document.querySelector("h1")!);
        return {
          bodyLetterSpacing: body.letterSpacing,
          headingLetterSpacing: h1.letterSpacing,
          lineHeightRatio: parseFloat(body.lineHeight) / parseFloat(body.fontSize),
        };
      });
      // Indic matras/conjuncts must not be distorted by negative/wide tracking.
      expect(styles.bodyLetterSpacing).toBe("normal");
      expect(styles.headingLetterSpacing).toBe("normal");
      expect(styles.lineHeightRatio).toBeGreaterThanOrEqual(1.65);
      await expectNoHorizontalOverflow(page);
    }
  });

  test("report form shows localized field validation in Telugu", async ({ page }) => {
    await gotoReady(page, "/report");
    await page.getByTestId("language-pill").click();
    await page.getByTestId("lang-option-te").click();
    await expect(page.locator("html")).toHaveAttribute("lang", "te");

    await page.getByTestId("report-submit").click();
    await expect(page.getByTestId("report-error")).toHaveText("హైలైట్ చేసిన ఫీల్డ్‌లను సరిచేసి మళ్లీ ప్రయత్నించండి.");
    await expect(page.getByText("శీర్షిక కనీసం 3 అక్షరాలు ఉండాలి.")).toBeVisible();
    await expect(page.getByText("వివరణ కనీసం 5 అక్షరాలు ఉండాలి.")).toBeVisible();
  });

  test("login failure message is localized in Hindi", async ({ page }) => {
    await gotoReady(page, "/login");
    await page.getByTestId("login-lang-hi").click();
    await expect(page.locator("html")).toHaveAttribute("lang", "hi");
    await page.getByTestId("login-email").fill("owner@hostelos.demo");
    await page.getByTestId("login-password").fill("wrong-password");
    await page.getByTestId("login-submit").click();
    await expect(page.getByTestId("login-error")).toContainText("ईमेल या पासवर्ड ग़लत है।");
  });

  test("owner analytics stays inside the viewport in Telugu at 390px", async ({ page }) => {
    await loginAsDemo(page, "owner");
    await page.getByTestId("language-pill").click();
    await page.getByTestId("lang-option-te").click();
    await expect(page.locator("html")).toHaveAttribute("lang", "te");

    await page.setViewportSize({ width: 390, height: 844 });
    await gotoReady(page, "/owner/analytics");
    await expect(page.getByTestId("trend-chart-canvas")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(TELUGU);
    await expectNoHorizontalOverflow(page);
  });
});
