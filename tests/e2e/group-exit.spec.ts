import { expect, test, type Page } from "@playwright/test";
import { gotoReady, loginAsDemo } from "./helpers";

async function signOutStudent(page: Page) {
  await gotoReady(page, "/student/profile");
  await page.getByTestId("student-sign-out").click();
  await expect(page).toHaveURL(/\/login$/);
}

async function fillExitForm(page: Page, destination: string, reasonText: string) {
  await page.getByTestId("reason-category-personal").click();
  await page.getByTestId("input-destination").fill(destination);
  await page.getByTestId("input-reason-text").fill(reasonText);
  await page.getByTestId("preset-2h").click();
}

test.describe("Group exit requests", () => {
  test("lead adds a same-hostel companion, submits, and companion/warden see group details with lead-only actions", async ({ page }) => {
    await loginAsDemo(page, "student");
    await gotoReady(page, "/student/new");
    await expect(page.getByTestId("student-new-page")).toBeVisible();
    await expect(page.getByTestId("group-picker")).toBeVisible();

    // Search for the companion by roll number and add them.
    await page.getByTestId("group-mate-search").fill("24ME118");
    await page.getByTestId("group-add-stu-131").click();
    await expect(page.getByTestId("group-selected-stu-131")).toContainText("Kiran Kumar");
    await expect(page.getByTestId("group-size")).toContainText("2 of 6");

    // Remove and re-add to confirm the picker supports edits.
    await page.getByTestId("group-remove-stu-131").click();
    await expect(page.getByTestId("group-empty")).toBeVisible();
    await expect(page.getByTestId("group-size")).toContainText("1 of 6");
    await page.getByTestId("group-add-stu-131").click();
    await expect(page.getByTestId("group-selected-stu-131")).toBeVisible();

    await fillExitForm(page, "State Central Library, Afzalgunj", "Group study visit for the mini project.");
    await page.getByTestId("submit-request").click();
    await page.waitForURL(/\/student\/requests\/[0-9a-f-]{36}$/);
    const requestId = page.url().split("/").pop() as string;

    // Lead detail view shows the group with lead hint.
    await expect(page.getByTestId("group-members")).toBeVisible();
    await expect(page.getByTestId("group-members-count")).toContainText("Group of 2");
    await expect(page.getByTestId("group-members-role-stu-001")).toContainText("Lead");
    await expect(page.getByTestId("group-members-role-stu-131")).toContainText("Companion");
    await expect(page.getByTestId("lead-group-hint")).toBeVisible();
    await expect(page.getByTestId("companion-notice")).toHaveCount(0);

    // Companion: notification, home card, read-only detail, no lead actions.
    await signOutStudent(page);
    await loginAsDemo(page, "student4");
    await expect(page).toHaveURL(/\/student$/);
    await expect(page.getByTestId("home-group")).toBeVisible();
    await expect(page.getByTestId("home-group-count")).toContainText("Group of 2");
    await expect(page.getByTestId("home-companion-notice")).toBeVisible();
    await expect(page.getByTestId("home-edit-active")).toHaveCount(0);

    await gotoReady(page, `/student/requests/${requestId}`);
    await expect(page.getByTestId("companion-notice")).toBeVisible();
    await expect(page.getByTestId("group-members")).toBeVisible();
    await expect(page.getByTestId("student-detail-edit")).toHaveCount(0);
    await expect(page.getByTestId("student-detail-cancel")).toHaveCount(0);
    await expect(page.getByTestId("student-detail-correction")).toHaveCount(0);
    await expect(page.getByTestId("lead-group-hint")).toHaveCount(0);

    await gotoReady(page, "/student/notifications");
    await expect(page.getByTestId("student-alerts-page")).toContainText("Added to group exit request");

    await gotoReady(page, "/student/history");
    await expect(page.getByTestId(`history-group-badge-${requestId}`)).toContainText("Group of 2");
    await expect(page.getByTestId(`history-companion-badge-${requestId}`)).toContainText("Companion");

    // Warden: easy-mode going-out card shows the whole group.
    await signOutStudent(page);
    await loginAsDemo(page, "warden");
    await expect(page).toHaveURL(/\/warden$/);
    await page.getByTestId("language-pill").click();
    await page.getByTestId("lang-option-en").click();
    await gotoReady(page, "/warden/going-out");
    await expect(page.getByTestId(`pending-card-${requestId}`)).toBeVisible();
    await expect(page.getByTestId(`group-members-${requestId}`)).toBeVisible();
    await expect(page.getByTestId(`group-members-${requestId}-count`)).toContainText("Group of 2");
    await expect(page.getByTestId(`group-members-${requestId}-member-stu-131`)).toContainText("Kiran Kumar");
    await expect(page.getByTestId(`group-members-${requestId}-role-stu-131`)).toContainText("Companion");
    await expect(page.getByTestId(`group-members-${requestId}-role-stu-001`)).toContainText("Lead");

    // Warden (advanced mode): search by companion name, see group info in the request modal.
    await gotoReady(page, "/warden/settings");
    await page.getByTestId("switch-mode").click();
    await expect(page).toHaveURL(/\/warden\/overview$/);
    await gotoReady(page, "/warden/requests");
    await page.getByTestId("requests-search").fill("Kiran Kumar");
    await expect(page.getByTestId(`request-row-${requestId}`)).toBeVisible();
    await expect(page.getByTestId(`request-group-badge-${requestId}`)).toContainText("Group of 2");
    await page.getByTestId(`request-open-${requestId}`).click();
    await expect(page.getByTestId("request-detail-dialog")).toBeVisible();
    await expect(page.getByTestId("warden-detail-group")).toBeVisible();
    await expect(page.getByTestId("warden-detail-group-member-stu-131")).toContainText("Kiran Kumar");
    await expect(page.getByTestId("warden-detail-group-role-stu-131")).toContainText("Companion");
    await expect(page.getByTestId("warden-detail-group-role-stu-001")).toContainText("Lead");
  });

  test("picker enforces the 6-student maximum and disables further search", async ({ page }) => {
    await loginAsDemo(page, "student");
    await gotoReady(page, "/student/new");
    await expect(page.getByTestId("group-picker")).toBeVisible();
    await expect(page.getByTestId("group-add-stu-131")).toBeVisible();

    // Add 5 available companions from the loaded results.
    for (let i = 0; i < 5; i++) {
      const addButton = page.locator('[data-testid^="group-add-"]').first();
      await expect(addButton).toBeVisible();
      await addButton.click();
    }
    await expect(page.getByTestId("group-size")).toContainText("6 of 6");
    await expect(page.getByTestId("group-max-reached")).toBeVisible();
    await expect(page.getByTestId("group-mate-search")).toBeDisabled();
    await expect(page.getByTestId("group-selected").locator("li")).toHaveCount(5);
  });
});
