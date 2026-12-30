import { expect, test } from "@playwright/test";
import { gotoReady, loginAsDemo, readStoredIssues, submitReport } from "./helpers";

test.describe("Owner triage inbox", () => {
  test("kind filters, triage dialog and persisted status/note in demo mode", async ({ page }) => {
    // Submit one suggestion and one feedback from the public form.
    await gotoReady(page, "/report");
    const suggestionRef = await submitReport(page, {
      kind: "suggestion",
      title: "Suggestion for faster check-in",
      description: "Please add a QR shortcut for regular going-out requests.",
      category: "improvement",
      correction: "Correction: this is only needed for the main gate, not the hostel desk.",
    });
    await page.getByTestId("report-another").click();
    await expect(page.getByTestId("report-title")).toHaveValue("");
    const feedbackRef = await submitReport(page, {
      kind: "feedback",
      title: "Feedback about the new dashboard",
      description: "The dashboard loads quickly and the new layout is clear.",
      category: "praise",
    });
    expect(suggestionRef).not.toBe(feedbackRef);

    const stored = await readStoredIssues(page);
    const suggestion = stored.find((i) => i.reference === suggestionRef)!;
    const feedback = stored.find((i) => i.reference === feedbackRef)!;
    expect(stored).toHaveLength(2);

    // Owner signs in and sees both reports in the inbox.
    await loginAsDemo(page, "owner");
    await gotoReady(page, "/owner/issues");
    await expect(page.getByTestId("owner-issues-page")).toBeVisible();
    const rows = page.locator('[data-testid^="issue-row-"]');
    await expect(rows).toHaveCount(2);
    await expect(page.getByTestId(`issue-row-${suggestion.id}`)).toHaveAttribute("data-kind", "suggestion");
    await expect(page.getByTestId(`issue-row-${feedback.id}`)).toHaveAttribute("data-kind", "feedback");

    // Kind filter narrows the table to only that kind.
    await page.getByTestId("kind-filter-suggestion").click();
    await expect(rows).toHaveCount(1);
    await expect(page.getByTestId(`issue-row-${suggestion.id}`)).toBeVisible();
    await expect(page.getByTestId(`issue-row-${feedback.id}`)).toHaveCount(0);

    await page.getByTestId("kind-filter-feedback").click();
    await expect(rows).toHaveCount(1);
    await expect(page.getByTestId(`issue-row-${feedback.id}`)).toBeVisible();

    await page.getByTestId("kind-filter-all").click();
    await expect(rows).toHaveCount(2);

    // Open the suggestion, verify kind badge, triage it with a resolution note.
    await page.getByTestId(`issue-open-${suggestion.id}`).click();
    const dialog = page.getByTestId("issue-dialog");
    await expect(dialog).toBeVisible();
    await expect(page.getByTestId("issue-kind-badge")).toContainText(/suggest/i);
    await expect(page.getByTestId("issue-correction")).toContainText(
      "Correction: this is only needed for the main gate, not the hostel desk.",
    );
    await page.getByTestId("issue-status-select").selectOption("triaged");
    await page.getByTestId("issue-note").fill("Thanks — added to the roadmap for next sprint.");
    await page.getByTestId("issue-save").click();
    await expect(dialog).toBeHidden();

    await expect(page.getByTestId(`issue-row-${suggestion.id}`)).toHaveAttribute("data-status", "triaged");

    // Persisted in demo storage and after reload.
    const updated = (await readStoredIssues(page)).find((i) => i.id === suggestion.id)!;
    expect(updated.status).toBe("triaged");
    expect(updated.resolutionNote).toBe("Thanks — added to the roadmap for next sprint.");

    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.getByTestId(`issue-row-${suggestion.id}`)).toHaveAttribute("data-status", "triaged");
    await expect(page.getByTestId(`issue-row-${suggestion.id}`)).toContainText("Triaged");

    // Status filter shows only the triaged report.
    await page.getByTestId("issues-filter-triaged").click();
    await expect(rows).toHaveCount(1);
    await expect(page.getByTestId(`issue-row-${suggestion.id}`)).toBeVisible();
  });
});
