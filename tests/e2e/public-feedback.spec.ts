import { expect, test } from "@playwright/test";
import { gotoReady, readStoredIssues, submitReport } from "./helpers";

test.describe("Public feedback & suggestions", () => {
  test("report form validates required fields and stores a suggestion in demo mode", async ({ page }) => {
    await gotoReady(page, "/report");
    await expect(page.getByTestId("report-page")).toBeVisible();
    await expect(page.getByTestId("report-storage-note")).toBeVisible();

    // Empty submit is blocked with visible validation errors.
    await page.getByTestId("report-submit").click();
    await expect(page.getByTestId("report-error")).toBeVisible();
    await expect(page.getByTestId("report-success")).toHaveCount(0);

    // Suggestions expose suggestion-specific categories.
    await page.getByTestId("kind-suggestion").click();
    await expect(page.getByTestId("kind-suggestion")).toHaveAttribute("aria-pressed", "true");
    const options = await page.getByTestId("report-category").locator("option").allTextContents();
    expect(options.length).toBeGreaterThan(0);
    await expect(page.getByTestId("report-category")).toHaveValue("feature");

    // The optional correction field is clearly marked optional and starts empty.
    await expect(page.getByTestId("report-correction")).toHaveValue("");
    await expect(page.locator('label[for="report-correction"]')).toContainText(/optional/i);

    const reference = await submitReport(page, {
      kind: "suggestion",
      title: "Add dark mode to the warden console",
      description: "Wardens work night shifts; a dark theme would reduce eye strain.",
      category: "feature",
      severity: "low",
      correction: "This is for the warden console at night, not the student app.",
    });
    expect(reference).toMatch(/^HOS-[0-9A-F]{8}$/);
    await expect(page.getByTestId("report-updates-link")).toBeVisible();
    await expect(page.getByTestId("report-another")).toBeVisible();

    const stored = await readStoredIssues(page);
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      kind: "suggestion",
      title: "Add dark mode to the warden console",
      category: "feature",
      severity: "low",
      status: "open",
      correction: "This is for the warden console at night, not the student app.",
      reference,
    });

    // Submitting another report resets the correction field and allows leaving it blank.
    await page.getByTestId("report-another").click();
    await expect(page.getByTestId("report-correction")).toHaveValue("");
    const reference2 = await submitReport(page, {
      kind: "issue",
      title: "No correction report",
      description: "Submitting without a correction should store null.",
      category: "bug",
    });
    const stored2 = await readStoredIssues(page);
    const second = stored2.find((i) => i.reference === reference2)!;
    expect(second.correction).toBeNull();
  });

  test("feedback page starts on suggestions, switches to feedback kind and stores it", async ({ page }) => {
    await gotoReady(page, "/feedback");
    await expect(page.getByTestId("kind-suggestion")).toHaveAttribute("aria-pressed", "true");

    await page.getByTestId("kind-feedback").click();
    await expect(page.getByTestId("kind-feedback")).toHaveAttribute("aria-pressed", "true");
    // Feedback categories replace suggestion categories.
    const options = await page.getByTestId("report-category").locator("option").evaluateAll((els) =>
      els.map((el) => (el as HTMLOptionElement).value),
    );
    expect(options).toContain("praise");
    expect(options).not.toContain("feature");

    const reference = await submitReport(page, {
      kind: "feedback",
      title: "The new feedback form is easy to use",
      description: "Submitting feedback took less than a minute on my phone.",
      category: "praise",
      severity: "low",
    });
    expect(reference).toMatch(/^HOS-[0-9A-F]{8}$/);

    const stored = await readStoredIssues(page);
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      kind: "feedback",
      category: "praise",
      title: "The new feedback form is easy to use",
      reference,
    });
  });

  test("public updates page shows the demo notice, empty state and intake links", async ({ page }) => {
    await gotoReady(page, "/updates");
    await expect(page.getByTestId("updates-page")).toBeVisible();
    await expect(page.getByTestId("updates-demo-hint")).toBeVisible();
    await expect(page.getByTestId("updates-empty")).toBeVisible();
    await expect(page.getByTestId("updates-report-link")).toHaveAttribute("href", "/report");
    await expect(page.getByTestId("updates-feedback-link")).toHaveAttribute("href", "/feedback");
  });
});
