import { expect, test, type Page } from "@playwright/test";
import { gotoReady, loginAsDemo, readStoredIssues, submitReport } from "./helpers";

// 32×16 two-tone PNG generated once and embedded so the test needs no fixture files.
const SCREENSHOT_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAACAAAAAQCAIAAAD4YuoOAAAAIklEQVR42mNQTX5NEvr49SdJiGHUglELRi0YtWDUgqFgAQBqelI9+rs3LgAAAABJRU5ErkJggg==";

function screenshotFile() {
  return {
    name: "mobile-overlap.png",
    mimeType: "image/png",
    buffer: Buffer.from(SCREENSHOT_PNG_BASE64, "base64"),
  };
}

async function uploadScreenshot(page: Page) {
  await page.getByTestId("screenshot-input").setInputFiles(screenshotFile());
  await expect(page.getByTestId("annotate-canvas")).toBeVisible({ timeout: 15_000 });
}

async function clickCanvasAt(page: Page, nx: number, ny: number) {
  const canvas = page.getByTestId("annotate-canvas");
  const box = await canvas.boundingBox();
  if (!box) throw new Error("Annotation canvas is not visible");
  await canvas.click({ position: { x: box.width * nx, y: box.height * ny } });
}

test.describe("Issue screenshots & follow-ups", () => {
  test("annotate a screenshot, track status, follow up after resolution and delete after resolution", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await gotoReady(page, "/report");
    await expect(page.getByTestId("report-page")).toBeVisible();
    await expect(page.getByTestId("report-header-status-link")).toHaveAttribute("href", "/report/status");

    // Invalid file types are rejected with a clear message and no canvas.
    await page.getByTestId("screenshot-input").setInputFiles({
      name: "notes.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("not an image"),
    });
    await expect(page.getByTestId("screenshot-error")).toContainText(/PNG, JPEG or WebP/i);
    await expect(page.getByTestId("annotate-canvas")).toHaveCount(0);

    // A valid image opens the annotator; remove resets back to the upload button.
    await uploadScreenshot(page);
    await expect(page.getByTestId("annotate-count")).toContainText("0");
    await page.getByTestId("screenshot-remove").click();
    await expect(page.getByTestId("screenshot-upload")).toBeVisible();
    await expect(page.getByTestId("annotate-canvas")).toHaveCount(0);

    // Upload again and draw one of each annotation kind.
    await uploadScreenshot(page);
    await page.getByTestId("annotate-tool-pin").click();
    await clickCanvasAt(page, 0.25, 0.3);
    await expect(page.getByTestId("annotate-count")).toContainText("1");

    await page.getByTestId("annotate-tool-arrow").click();
    await clickCanvasAt(page, 0.2, 0.75);
    await expect(page.getByTestId("annotate-hint")).toContainText(/end point/i);
    await clickCanvasAt(page, 0.6, 0.4);
    await expect(page.getByTestId("annotate-count")).toContainText("2");

    await page.getByTestId("annotate-tool-circle").click();
    await clickCanvasAt(page, 0.55, 0.25);
    await clickCanvasAt(page, 0.85, 0.7);
    await expect(page.getByTestId("annotate-count")).toContainText("3");

    await page.getByTestId("annotate-tool-comment").click();
    await page.getByTestId("annotate-comment-input").fill("Submit label overlaps the button border");
    await clickCanvasAt(page, 0.4, 0.55);
    await expect(page.getByTestId("annotate-count")).toContainText("4");

    // Undo removes the last mark; placing the comment again restores the count.
    await page.getByTestId("annotate-undo").click();
    await expect(page.getByTestId("annotate-count")).toContainText("3");
    await page.getByTestId("annotate-comment-input").fill("Submit label overlaps the button border");
    await clickCanvasAt(page, 0.4, 0.55);
    await expect(page.getByTestId("annotate-count")).toContainText("4");

    const reference = await submitReport(page, {
      kind: "issue",
      title: "Submit button overlaps its label on mobile",
      description: "On a narrow phone screen the submit label sits under the border of the button.",
      category: "bug",
      severity: "high",
    });

    // Success screen links to the public status tracker with the reference prefilled.
    await expect(page.getByTestId("report-track-link")).toHaveAttribute(
      "href",
      `/report/status?reference=${reference}`,
    );

    const stored = await readStoredIssues(page);
    expect(stored).toHaveLength(1);
    const report = stored[0];
    expect(report.screenshot).toBeTruthy();
    expect(report.screenshot!.imageData.startsWith("data:image/jpeg;base64,")).toBe(true);
    expect(report.screenshot!.width).toBeGreaterThan(0);
    expect(report.screenshot!.height).toBeGreaterThan(0);
    expect(report.screenshot!.annotations.map((annotation) => annotation.kind)).toEqual([
      "pin",
      "arrow",
      "circle",
      "comment",
    ]);
    for (const annotation of report.screenshot!.annotations) {
      expect(annotation.id.length).toBeGreaterThan(0);
      expect(annotation.x).toBeGreaterThanOrEqual(0);
      expect(annotation.x).toBeLessThanOrEqual(1);
      expect(annotation.y).toBeGreaterThanOrEqual(0);
      expect(annotation.y).toBeLessThanOrEqual(1);
      if (annotation.kind === "arrow" || annotation.kind === "circle") {
        expect(annotation.x2).toBeGreaterThanOrEqual(0);
        expect(annotation.y2).toBeLessThanOrEqual(1);
      }
      if (annotation.kind === "comment") {
        expect(annotation.text).toBe("Submit label overlaps the button border");
      }
    }
    expect(report.followups).toEqual([]);

    // The reporter opens the tracker from the success screen: status, screenshot and locked follow-ups.
    await page.getByTestId("report-track-link").click();
    await expect(page.getByTestId("report-status-page")).toBeVisible();
    await expect(page.getByTestId("status-report")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("status-badge")).toHaveAttribute("data-status", "open");
    await expect(page.getByTestId("status-screenshot")).toBeVisible();
    await expect(page.getByTestId("status-screenshot-count")).toContainText("4");
    await expect(page.getByTestId("followup-locked")).toBeVisible();
    await expect(page.getByTestId("followup-form")).toHaveCount(0);
    await expect(page.getByTestId("status-followups-empty")).toBeVisible();

    // Owner sees the screenshot row indicator and the annotated screenshot in the triage dialog.
    await loginAsDemo(page, "owner");
    await gotoReady(page, "/owner/issues");
    await expect(page.getByTestId("owner-issues-page")).toBeVisible();
    await expect(page.getByTestId(`issue-row-screenshot-${report.id}`)).toBeVisible();
    await expect(page.getByTestId(`issue-row-followups-${report.id}`)).toHaveCount(0);

    await page.getByTestId(`issue-open-${report.id}`).click();
    const dialog = page.getByTestId("issue-dialog");
    await expect(dialog).toBeVisible();
    await expect(page.getByTestId("issue-screenshot")).toBeVisible();
    await expect(page.getByTestId("issue-screenshot-count")).toContainText("4");
    await expect(page.getByTestId("issue-screenshot-delete")).toBeDisabled();
    await expect(page.getByTestId("issue-screenshot-locked-note")).toBeVisible();
    await expect(page.getByTestId("issue-screenshot-empty")).toHaveCount(0);
    await expect(page.getByTestId("issue-followups-empty")).toBeVisible();

    // Resolve the report with a note.
    await page.getByTestId("issue-status-select").selectOption("resolved");
    await page.getByTestId("issue-note").fill("Fixed the button spacing on small screens and deployed it.");
    await page.getByTestId("issue-save").click();
    await expect(dialog).toBeHidden();
    await expect(page.getByTestId(`issue-row-${report.id}`)).toHaveAttribute("data-status", "resolved");

    // Reopening shows deletion is now allowed.
    await page.getByTestId(`issue-open-${report.id}`).click();
    await expect(dialog).toBeVisible();
    await expect(page.getByTestId("issue-screenshot-delete")).toBeEnabled();
    await expect(page.getByTestId("issue-screenshot-locked-note")).toHaveCount(0);
    await page.getByTestId("issue-cancel").click();
    await expect(dialog).toBeHidden();

    // Reporter follow-up unlocks only after resolution.
    await gotoReady(page, `/report/status?reference=${reference}`);
    await expect(page.getByTestId("status-report")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("status-badge")).toHaveAttribute("data-status", "resolved");
    await expect(page.getByTestId("status-resolution")).toContainText("Fixed the button spacing");
    await expect(page.getByTestId("followup-locked")).toHaveCount(0);
    await expect(page.getByTestId("followup-form")).toBeVisible();
    await expect(page.getByTestId("followup-identity")).toContainText("Dr. Rajeshwari Prasad");

    // Short follow-ups are rejected client-side.
    await page.getByTestId("followup-body").fill("ok");
    await page.getByTestId("followup-submit").click();
    await expect(page.getByTestId("followup-error")).toBeVisible();
    await expect(page.getByTestId("followup-success")).toHaveCount(0);

    await page.getByTestId("followup-kind").selectOption("suggestion");
    await page
      .getByTestId("followup-body")
      .fill("The overlap is fixed on my phone now. Please add a spacing regression test for small screens.");
    await page.getByTestId("followup-submit").click();
    await expect(page.getByTestId("followup-success")).toBeVisible();
    await expect(page.getByTestId("status-followup-item")).toHaveCount(1);
    await expect(page.getByTestId("status-followup-item").first()).toContainText("spacing regression test");
    await expect(page.getByTestId("status-followup-item").first()).toHaveAttribute("data-kind", "suggestion");

    const withFollowup = (await readStoredIssues(page))[0];
    expect(withFollowup.followups).toHaveLength(1);
    expect(withFollowup.followups![0]).toMatchObject({
      kind: "suggestion",
      authorProfileId: "p-owner",
      authorName: "Dr. Rajeshwari Prasad",
      authorRole: "super_admin",
    });
    expect(withFollowup.screenshot).toBeTruthy();

    // Owner inbox shows the screenshot + follow-up row indicators and follow-up item in the dialog.
    await gotoReady(page, "/owner/issues");
    await expect(page.getByTestId(`issue-row-followups-${report.id}`)).toBeVisible();
    await page.getByTestId(`issue-open-${report.id}`).click();
    await expect(dialog).toBeVisible();
    await expect(page.getByTestId("issue-followup-item")).toHaveCount(1);
    await expect(page.getByTestId("issue-followup-item").first()).toContainText("spacing regression test");
    await expect(page.getByTestId("issue-followups-count")).toContainText("1");

    // Delete the screenshot after resolution: screenshot disappears, follow-ups survive.
    await page.getByTestId("issue-screenshot-delete").click();
    await expect(page.getByTestId("issue-screenshot-empty")).toBeVisible();
    await expect(page.getByTestId("issue-screenshot")).toHaveCount(0);
    await expect(page.getByTestId("issue-screenshot-delete")).toHaveCount(0);
    await expect(page.getByTestId("issue-followup-item")).toHaveCount(1);
    await page.getByTestId("issue-cancel").click();
    await expect(dialog).toBeHidden();
    await expect(page.getByTestId(`issue-row-screenshot-${report.id}`)).toHaveCount(0);
    await expect(page.getByTestId(`issue-row-followups-${report.id}`)).toBeVisible();

    const afterDelete = (await readStoredIssues(page))[0];
    expect(afterDelete.screenshot).toBeNull();
    expect(afterDelete.followups).toHaveLength(1);

    // The public status page reflects the deleted screenshot and keeps the follow-up visible.
    await gotoReady(page, `/report/status?reference=${reference}`);
    await expect(page.getByTestId("status-report")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("status-screenshot")).toHaveCount(0);
    await expect(page.getByTestId("status-screenshot-empty")).toBeVisible();
    await expect(page.getByTestId("status-followup-item")).toHaveCount(1);
    await expect(page.getByTestId("status-screenshot-count")).toHaveCount(0);
  });
});
