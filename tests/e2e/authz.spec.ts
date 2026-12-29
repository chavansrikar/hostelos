import { expect, test } from "@playwright/test";
import { gotoReady, loginAsDemo } from "./helpers";

test.describe("Route guards (demo mode UX guards)", () => {
  test("anonymous visitor is redirected to /login from owner pages", async ({ page }) => {
    await gotoReady(page, "/owner");
    await expect(page).toHaveURL(/\/login$/);
    await gotoReady(page, "/owner/updates");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("student cannot open owner pages", async ({ page }) => {
    await loginAsDemo(page, "student");
    await expect(page).toHaveURL(/\/student$/);

    await gotoReady(page, "/owner/updates");
    await expect(page).toHaveURL(/\/student$/);
    await expect(page.getByTestId("owner-updates-page")).toHaveCount(0);

    await gotoReady(page, "/owner/issues");
    await expect(page).toHaveURL(/\/student$/);
    await expect(page.getByTestId("owner-issues-page")).toHaveCount(0);
  });

  test("monitor cannot open owner-only updates manager", async ({ page }) => {
    await loginAsDemo(page, "monitor");
    await expect(page).toHaveURL(/\/monitor$/);
    await gotoReady(page, "/owner/updates");
    await expect(page).toHaveURL(/\/monitor$/);
    await expect(page.getByTestId("owner-updates-page")).toHaveCount(0);
  });

  test("owner is redirected away from warden console", async ({ page }) => {
    await loginAsDemo(page, "owner");
    await expect(page).toHaveURL(/\/owner$/);
    await gotoReady(page, "/warden");
    await expect(page).toHaveURL(/\/owner$/);
  });
});
