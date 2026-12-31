import { expect, test } from "@playwright/test";
import { gotoReady, loginAsDemo } from "./helpers";

const PUBLIC_PAGES = ["/", "/login", "/report", "/feedback", "/updates"];
const VIEWPORTS = [
  { name: "narrow-phone", width: 320, height: 568 },
  { name: "small-phone", width: 360, height: 640 },
  { name: "phone", width: 390, height: 844 },
  { name: "tablet", width: 820, height: 1180 },
  { name: "desktop", width: 1280, height: 800 },
];

async function expectNoHorizontalOverflow(page: import("@playwright/test").Page) {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return { scrollWidth: doc.scrollWidth, clientWidth: doc.clientWidth };
  });
  expect(
    overflow.scrollWidth,
    `horizontal overflow: scrollWidth ${overflow.scrollWidth} > viewport ${overflow.clientWidth}`,
  ).toBeLessThanOrEqual(overflow.clientWidth + 1);
}

test.describe("Responsive layout matrix", () => {
  for (const viewport of VIEWPORTS) {
    test(`public pages fit ${viewport.name} (${viewport.width}x${viewport.height})`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      for (const path of PUBLIC_PAGES) {
        await gotoReady(page, path);
        await expect(page.locator("main").first()).toBeVisible();
        await expect(page.locator("h1").first()).toBeVisible();
        await expectNoHorizontalOverflow(page);
      }
    });
  }

  test("owner updates and issues pages fit desktop and phone widths", async ({ page }) => {
    await loginAsDemo(page, "owner");
    for (const viewport of [
      { width: 1280, height: 800 },
      { width: 390, height: 844 },
      { width: 320, height: 568 },
    ]) {
      await page.setViewportSize(viewport);
      for (const path of ["/owner", "/owner/updates", "/owner/issues"]) {
        await gotoReady(page, path);
        await expect(page.locator("h1").first()).toBeVisible();
        await expectNoHorizontalOverflow(page);
      }
    }
  });

  test("student shell fits a 320px phone", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await loginAsDemo(page, "student");
    for (const path of ["/student", "/student/new", "/student/history"]) {
      await gotoReady(page, path);
      await expect(page.locator("h1").first()).toBeVisible();
      await expectNoHorizontalOverflow(page);
    }
  });

  test("warden easy and modules shells fit a 320px phone", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await loginAsDemo(page, "warden");
    for (const path of ["/warden", "/modules", "/modules/canteen"]) {
      await gotoReady(page, path);
      await expect(page.locator("main").first()).toBeVisible();
      await expectNoHorizontalOverflow(page);
    }
  });
});
