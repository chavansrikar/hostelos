import {
  issueReference,
  isIssueFollowupKind,
  isIssueStatusResolved,
  MAX_FOLLOWUP_CHARS,
  type IssueCategory,
  type IssueFollowup,
  type IssueFollowupKind,
  type IssueKind,
  type IssueReport,
  type IssueScreenshot,
  type IssueStatus,
  type SiteUpdate,
  type SiteUpdateKind,
  type SiteUpdateStatus,
} from "./types";

/**
 * Demo-mode issue reports and website updates live in this browser's
 * localStorage only (like every other demo record) and are visibly labelled as
 * demo data in the UI. Neon mode uses `/api/issues` and `/api/updates` instead.
 */
export const DEMO_ISSUES_KEY = "hostelos.issues.v1";
export const DEMO_UPDATES_KEY = "hostelos.updates.v1";
const MAX_STORED = 100;

function canUseStorage(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function newId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function loadDemoIssues(): IssueReport[] {
  if (!canUseStorage()) return [];
  try {
    const raw = window.localStorage.getItem(DEMO_ISSUES_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is IssueReport =>
          !!item &&
          typeof item === "object" &&
          typeof (item as IssueReport).id === "string" &&
          typeof (item as IssueReport).title === "string" &&
          typeof (item as IssueReport).status === "string",
      )
      .map((item) => ({
        ...item,
        kind: item.kind ?? "issue",
        correction: typeof item.correction === "string" && item.correction.trim() ? item.correction : null,
        screenshot: item.screenshot && typeof item.screenshot.imageData === "string" ? item.screenshot : null,
        followups: Array.isArray(item.followups)
          ? item.followups.filter(
              (followup): followup is IssueFollowup =>
                !!followup &&
                typeof followup === "object" &&
                typeof followup.id === "string" &&
                typeof followup.body === "string" &&
                isIssueFollowupKind(followup.kind),
            )
          : [],
      }));
  } catch {
    return [];
  }
}

/**
 * Persists the issue list, degrading gracefully when localStorage is full:
 * first the full list, then only the newest screenshot, then no screenshots.
 * A report still renders in memory if every attempt is blocked.
 */
function saveDemoIssues(list: IssueReport[]): void {
  if (!canUseStorage()) return;
  const trimmed = list.slice(0, MAX_STORED);
  const attempts: IssueReport[][] = [
    trimmed,
    trimmed.map((issue, index) => (index === 0 ? issue : { ...issue, screenshot: null })),
    trimmed.map((issue) => ({ ...issue, screenshot: null })),
  ];
  for (const attempt of attempts) {
    try {
      window.localStorage.setItem(DEMO_ISSUES_KEY, JSON.stringify(attempt));
      return;
    } catch {
      // Storage quota exceeded or blocked: try the next, smaller payload.
    }
  }
}

export interface DemoIssueInput {
  kind?: IssueKind;
  title: string;
  description: string;
  category: IssueCategory;
  severity: IssueReport["severity"];
  pageUrl?: string | null;
  correction?: string | null;
  userAgent?: string | null;
  diagnostics?: Record<string, unknown>;
  screenshot?: IssueScreenshot | null;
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
    kind: input.kind ?? "issue",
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
    correction: input.correction?.trim() ? input.correction.trim() : null,
    userAgent: input.userAgent ?? null,
    diagnostics: input.diagnostics ?? {},
    resolutionNote: null,
    resolvedAt: null,
    createdAt: iso,
    updatedAt: iso,
    screenshot: input.screenshot
      ? { ...input.screenshot, createdAt: iso, updatedAt: iso }
      : null,
    followups: [],
  };
  saveDemoIssues([report, ...loadDemoIssues()]);
  return report;
}

/** Finds a demo report by its HOS-XXXXXXXX reference (case-insensitive). */
export function findDemoIssueByReference(reference: string): IssueReport | null {
  const normalized = reference.trim().toUpperCase();
  if (!normalized) return null;
  return loadDemoIssues().find((issue) => issue.reference.toUpperCase() === normalized) ?? null;
}

export type DemoFollowupResult =
  | { ok: true; followup: IssueFollowup; issue: IssueReport }
  | { ok: false; reason: "invalid" | "notFound" | "notResolved" };

/** Adds a reporter follow-up after resolution (demo parity with add_issue_followup). */
export function addDemoFollowup(
  reference: string,
  kind: IssueFollowupKind,
  body: string,
  author?: { profileId?: string | null; name?: string | null; role?: string | null } | null,
  now: Date = new Date(),
): DemoFollowupResult {
  const trimmedBody = body.trim();
  if (
    !isIssueFollowupKind(kind) ||
    trimmedBody.length < 3 ||
    trimmedBody.length > MAX_FOLLOWUP_CHARS
  ) {
    return { ok: false, reason: "invalid" };
  }
  const list = loadDemoIssues();
  const index = list.findIndex((item) => item.reference.toUpperCase() === reference.trim().toUpperCase());
  if (index === -1) return { ok: false, reason: "notFound" };
  const existing = list[index];
  if (!isIssueStatusResolved(existing.status)) return { ok: false, reason: "notResolved" };
  const followup: IssueFollowup = {
    id: newId(),
    kind,
    body: trimmedBody,
    authorProfileId: author?.profileId ?? null,
    authorName: author?.name ?? null,
    authorRole: author?.role ?? null,
    createdAt: now.toISOString(),
  };
  const next: IssueReport = { ...existing, followups: [...existing.followups, followup] };
  list[index] = next;
  saveDemoIssues(list);
  return { ok: true, followup, issue: next };
}

export type DemoIssueActionResult =
  | { ok: true; issue: IssueReport }
  | { ok: false; reason: "notFound" | "notResolved" | "noScreenshot" };

/** Deletes a demo screenshot once the report is resolved or closed (owner action). */
export function deleteDemoIssueScreenshot(issueId: string): DemoIssueActionResult {
  const list = loadDemoIssues();
  const index = list.findIndex((item) => item.id === issueId);
  if (index === -1) return { ok: false, reason: "notFound" };
  const existing = list[index];
  if (!isIssueStatusResolved(existing.status)) return { ok: false, reason: "notResolved" };
  if (!existing.screenshot) return { ok: false, reason: "noScreenshot" };
  const next: IssueReport = { ...existing, screenshot: null };
  list[index] = next;
  saveDemoIssues(list);
  return { ok: true, issue: next };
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

// ── Demo website updates (owner-managed changelog) ──────────────────────────

export function loadDemoUpdates(): SiteUpdate[] {
  if (!canUseStorage()) return [];
  try {
    const raw = window.localStorage.getItem(DEMO_UPDATES_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SiteUpdate =>
        !!item &&
        typeof item === "object" &&
        typeof (item as SiteUpdate).id === "string" &&
        typeof (item as SiteUpdate).title === "string" &&
        typeof (item as SiteUpdate).status === "string",
    );
  } catch {
    return [];
  }
}

function saveDemoUpdates(list: SiteUpdate[]): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(DEMO_UPDATES_KEY, JSON.stringify(list.slice(0, MAX_STORED)));
  } catch {
    // Storage full or blocked: the returned update still renders in memory.
  }
}

export function loadDemoPublishedUpdates(): SiteUpdate[] {
  return loadDemoUpdates()
    .filter((update) => update.status === "published")
    .sort((a, b) => (b.publishedAt ?? b.createdAt).localeCompare(a.publishedAt ?? a.createdAt));
}

export interface DemoUpdateInput {
  id?: string | null;
  title: string;
  body: string;
  kind: SiteUpdateKind;
  status: SiteUpdateStatus;
  issueId?: string | null;
}

export function saveDemoUpdate(input: DemoUpdateInput, now: Date = new Date()): SiteUpdate {
  const iso = now.toISOString();
  const list = loadDemoUpdates();
  const existing = input.id ? list.find((item) => item.id === input.id) : undefined;
  const id = existing?.id ?? input.id ?? newId();
  const issueId = input.issueId ?? null;
  const linked = issueId ? loadDemoIssues().find((issue) => issue.id === issueId) : undefined;
  const update: SiteUpdate = {
    id,
    title: input.title.trim(),
    body: input.body.trim(),
    kind: input.kind,
    status: input.status,
    issueId,
    issueReference: linked ? linked.reference : null,
    publishedAt:
      input.status === "published" ? existing?.publishedAt ?? iso : null,
    createdAt: existing?.createdAt ?? iso,
    updatedAt: iso,
  };
  const next = existing ? list.map((item) => (item.id === id ? update : item)) : [update, ...list];
  saveDemoUpdates(next);
  return update;
}

export function deleteDemoUpdate(id: string): boolean {
  const list = loadDemoUpdates();
  const next = list.filter((item) => item.id !== id);
  if (next.length === list.length) return false;
  saveDemoUpdates(next);
  return true;
}
