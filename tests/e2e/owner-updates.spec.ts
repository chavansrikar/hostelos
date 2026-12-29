import { expect, test } from "@playwright/test";
import {
  gotoReady,
  loginAsDemo,
  readStoredIssues,
  readStoredUpdates,
  submitReport,
} from "./helpers";

test.describe("Owner website updates manager", () => {
  test("draft → publish → public visibility → edit → delete, with linked report", async ({ page }) => {
    // 1. A visitor submits a suggestion so the owner can link the update to it.
    await gotoReady(page, "/report");
    const reference = await submitReport(page, {
      kind: "suggestion",
      title: "Add a public changelog",
      description: "Students want to see what changed after sending feedback.",
      category: "feature",
    });
    const [issue] = await readStoredIssues(page);
    expect(issue.reference).toBe(reference);

    // 2. Owner signs in and opens the updates manager from the sidebar.
    await loginAsDemo(page, "owner");
    await expect(page).toHaveURL(/\/owner$/);
    await page.getByTestId("nav-updates").click();
    await expect(page).toHaveURL(/\/owner\/updates$/);
    await expect(page.getByTestId("owner-updates-page")).toBeVisible();
    await expect(page.getByTestId("updates-empty")).toBeVisible();

    // 3. Create a draft linked to the suggestion.
    await page.getByTestId("update-new").click();
    const dialog = page.getByTestId("update-dialog");
    await expect(dialog).toBeVisible();
    await page.getByTestId("update-title").fill("Public changelog launched");
    await page
      .getByTestId("update-body")
      .fill("You can now follow what changed on HOSTELOS after your feedback.");
    await page.getByTestId("update-kind").selectOption("new");
    await page.getByTestId("update-status").selectOption("draft");
    await page.getByTestId("update-issue").selectOption(issue.id);
    await page.getByTestId("update-save").click();
    await expect(dialog).toBeHidden();

    const draft = (await readStoredUpdates(page)).find((u) => u.title === "Public changelog launched");
    expect(draft).toBeTruthy();
    expect(draft?.status).toBe("draft");
    expect(draft?.publishedAt).toBeNull();
    expect(draft?.issueReference).toBe(reference);

    const card = page.getByTestId(`update-card-${draft!.id}`);
    await expect(card).toBeVisible();
    await expect(card).toHaveAttribute("data-status", "draft");
    await expect(card).toContainText(reference);

    // 4. Draft is hidden from the public updates page.
    await gotoReady(page, "/updates");
    await expect(page.getByTestId("updates-empty")).toBeVisible();
    await expect(page.getByText("Public changelog launched")).toHaveCount(0);

    // 5. Publish from the manager; public page now lists it.
    await gotoReady(page, "/owner/updates");
    await page.getByTestId(`update-toggle-${draft!.id}`).click();
    await expect(page.getByTestId(`update-card-${draft!.id}`)).toHaveAttribute("data-status", "published");
    const published = (await readStoredUpdates(page)).find((u) => u.id === draft!.id);
    expect(published?.status).toBe("published");
    expect(published?.publishedAt).toBeTruthy();

    await gotoReady(page, "/updates");
    await expect(page.getByTestId("updates-list")).toBeVisible();
    await expect(page.getByTestId(`update-card-${draft!.id}`)).toBeVisible();
    await expect(page.getByTestId(`update-card-${draft!.id}`)).toContainText("Public changelog launched");
    await expect(page.getByTestId(`update-card-${draft!.id}`)).toContainText(reference);

    // 6. Edit the published entry.
    await gotoReady(page, "/owner/updates");
    await page.getByTestId(`update-edit-${draft!.id}`).click();
    await expect(dialog).toBeVisible();
    await page.getByTestId("update-title").fill("Public changelog launched (v2)");
    await page.getByTestId("update-save").click();
    await expect(dialog).toBeHidden();
    await expect(page.getByTestId(`update-card-${draft!.id}`)).toContainText("Public changelog launched (v2)");

    await gotoReady(page, "/updates");
    await expect(page.getByText("Public changelog launched (v2)")).toBeVisible();

    // 7. Delete the update; it disappears from the public page.
    await gotoReady(page, "/owner/updates");
    await page.getByTestId(`update-delete-${draft!.id}`).click();
    await page.getByTestId(`update-delete-confirm-${draft!.id}`).click();
    await expect(page.getByTestId(`update-card-${draft!.id}`)).toHaveCount(0);
    await expect(page.getByTestId("updates-empty")).toBeVisible();

    await gotoReady(page, "/updates");
    await expect(page.getByTestId("updates-empty")).toBeVisible();
    expect(await readStoredUpdates(page)).toHaveLength(0);
  });

  test("update dialog validates title and body before saving", async ({ page }) => {
    await loginAsDemo(page, "owner");
    await gotoReady(page, "/owner/updates");
    await page.getByTestId("update-new").click();
    await page.getByTestId("update-save").click();
    await expect(page.getByTestId("update-error")).toBeVisible();
    await page.getByTestId("update-title").fill("Valid title");
    await page.getByTestId("update-body").fill("x");
    await page.getByTestId("update-save").click();
    await expect(page.getByTestId("update-error")).toBeVisible();
    await expect(page.getByTestId("update-dialog")).toBeVisible();
    await page.getByTestId("update-cancel").click();
    await expect(page.getByTestId("update-dialog")).toBeHidden();
  });
});
