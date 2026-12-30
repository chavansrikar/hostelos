import { expect, type Page } from "@playwright/test";

export type DemoAccountKey = "owner" | "monitor" | "warden" | "warden2" | "student" | "student2" | "student4";

export async function gotoReady(page: Page, path: string) {
  const response = await page.goto(path, { waitUntil: "domcontentloaded" });
  expect(response?.status() ?? 0).toBeLessThan(400);
  await expect(page.locator("body")).toBeVisible();
  // Wait until client hydration finishes rendering instead of the loading screen.
  await expect(page.getByText(/Loading/i)).toHaveCount(0, { timeout: 15_000 }).catch(() => {});
  // Providers set `data-lang` on <html> in an effect after React hydrates.
  // Waiting for it avoids clicking controls before their handlers are attached
  // on a cold dev-server compile.
  await expect(page.locator("html")).toHaveAttribute("data-lang", /^(en|te|hi)$/, { timeout: 15_000 }).catch(() => {});
}

export async function loginAsDemo(page: Page, account: DemoAccountKey) {
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  const button = page.getByTestId(`demo-account-${account}`);
  await expect(button).toBeVisible({ timeout: 15_000 });
  await button.click();
  try {
    await expect(page).not.toHaveURL(/\/login$/, { timeout: 5_000 });
  } catch {
    // On a cold dev-server compile the first click can land before React
    // hydrates and attaches the demo sign-in handler; retry once hydrated.
    await expect(button).toBeVisible({ timeout: 15_000 });
    await button.click();
    await expect(page).not.toHaveURL(/\/login$/, { timeout: 15_000 });
  }
}

export interface StoredIssueAnnotation {
  id: string;
  kind: string;
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  text?: string;
}

export interface StoredIssueScreenshot {
  imageData: string;
  width: number;
  height: number;
  annotations: StoredIssueAnnotation[];
}

export interface StoredIssueFollowup {
  id: string;
  kind: string;
  body: string;
  authorProfileId: string | null;
  authorName: string | null;
  authorRole: string | null;
  createdAt: string;
}

export interface StoredIssue {
  id: string;
  reference: string;
  kind: "issue" | "suggestion" | "feedback";
  title: string;
  description: string;
  correction: string | null;
  category: string;
  severity: string;
  status: string;
  resolutionNote: string | null;
  screenshot?: StoredIssueScreenshot | null;
  followups?: StoredIssueFollowup[];
}

export interface StoredUpdate {
  id: string;
  title: string;
  body: string;
  kind: string;
  status: string;
  issueId: string | null;
  issueReference: string | null;
  publishedAt: string | null;
}

export async function readStoredIssues(page: Page): Promise<StoredIssue[]> {
  return page.evaluate(() => {
    const raw = window.localStorage.getItem("hostelos.issues.v1");
    return raw ? (JSON.parse(raw) as StoredIssue[]) : [];
  });
}

export async function readStoredUpdates(page: Page): Promise<StoredUpdate[]> {
  return page.evaluate(() => {
    const raw = window.localStorage.getItem("hostelos.updates.v1");
    return raw ? (JSON.parse(raw) as StoredUpdate[]) : [];
  });
}

export async function submitReport(
  page: Page,
  options: {
    kind?: "issue" | "suggestion" | "feedback";
    title: string;
    description: string;
    category?: string;
    severity?: string;
    correction?: string;
  },
) {
  await page.getByTestId(`kind-${options.kind ?? "issue"}`).click();
  await page.getByTestId("report-title").fill(options.title);
  await page.getByTestId("report-description").fill(options.description);
  if (options.category) await page.getByTestId("report-category").selectOption(options.category);
  if (options.severity) await page.getByTestId("report-severity").selectOption(options.severity);
  if (options.correction) await page.getByTestId("report-correction").fill(options.correction);
  await page.getByTestId("report-submit").click();
  const success = page.getByTestId("report-success");
  await expect(success).toBeVisible();
  const reference = (await page.getByTestId("report-reference").innerText()).trim();
  expect(reference).toMatch(/^HOS-[0-9A-F]{8}$/);
  return reference;
}
