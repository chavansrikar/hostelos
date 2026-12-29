import { issueReference, type IssueReport, type IssueStatus } from "./types";

/**
 * Demo-mode issue reports live in this browser's localStorage only (like every
 * other demo record) and are visibly labelled as demo data in the UI. Neon mode
 * uses `/api/issues` and `public.issue_reports` instead.
 */
export const DEMO_ISSUES_KEY = "hostelos.issues.v1";
const MAX_STORED = 100;

function canUseStorage(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export function loadDemoIssues(): IssueReport[] {
  if (!canUseStorage()) return [];
  try {
    const raw = window.localStorage.getItem(DEMO_ISSUES_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is IssueReport =>
        !!item &&
        typeof item === "object" &&
        typeof (item as IssueReport).id === "string" &&
        typeof (item as IssueReport).title === "string" &&
        typeof (item as IssueReport).status === "string",
    );
  } catch {
    return [];
  }
}

function saveDemoIssues(list: IssueReport[]): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(DEMO_ISSUES_KEY, JSON.stringify(list.slice(0, MAX_STORED)));
  } catch {
    // Storage full or blocked: the returned report still renders in memory.
  }
}

function newId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export interface DemoIssueInput {
  title: string;
  description: string;
  category: IssueReport["category"];
  severity: IssueReport["severity"];
  pageUrl?: string | null;
  userAgent?: string | null;
  diagnostics?: Record<string, unknown>;
  reporterProfileId?: string | null;
  reporterName?: string | null;
  reporterEmail?: string | null;
  reporterRole?: string | null;
}

export function addDemoIssue(input: DemoIssueInput, now: Date = new Date()): IssueReport {
  const id = newId();
  const iso = now.toISOString();
  const report: IssueReport = {
    id,
    reference: issueReference(id),
    title: input.title.trim(),
    description: input.description.trim(),
    category: input.category,
    severity: input.severity,
    status: "open",
    reporterProfileId: input.reporterProfileId ?? null,
    reporterName: input.reporterName ?? null,
    reporterEmail: input.reporterEmail ?? null,
    reporterRole: input.reporterRole ?? null,
    pageUrl: input.pageUrl ?? null,
    userAgent: input.userAgent ?? null,
    diagnostics: input.diagnostics ?? {},
    resolutionNote: null,
    resolvedAt: null,
    createdAt: iso,
    updatedAt: iso,
  };
  saveDemoIssues([report, ...loadDemoIssues()]);
  return report;
}

export function updateDemoIssue(
  id: string,
  status: IssueStatus,
  note: string | undefined,
  now: Date = new Date(),
): IssueReport | null {
  const list = loadDemoIssues();
  const index = list.findIndex((item) => item.id === id);
  if (index === -1) return null;
  const iso = now.toISOString();
  const existing = list[index];
  const next: IssueReport = {
    ...existing,
    status,
    resolutionNote: note === undefined ? existing.resolutionNote : note.trim() ? note.trim() : null,
    resolvedAt: status === "resolved" || status === "closed" ? (existing.resolvedAt ?? iso) : null,
    updatedAt: iso,
  };
  list[index] = next;
  saveDemoIssues(list);
  return next;
}
