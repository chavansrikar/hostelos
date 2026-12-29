/**
 * Live issue / bug reports. Shared by the public report form, the owner
 * triage page and the `/api/issues` route. Persistence lives in Neon
 * (`public.issue_reports`, migration 0010) or browser storage in demo mode.
 */

export const ISSUE_CATEGORIES = ["bug", "error", "data", "access", "performance", "other"] as const;
export type IssueCategory = (typeof ISSUE_CATEGORIES)[number];

export const ISSUE_SEVERITIES = ["low", "medium", "high", "critical"] as const;
export type IssueSeverity = (typeof ISSUE_SEVERITIES)[number];

export const ISSUE_STATUSES = ["open", "triaged", "resolved", "closed"] as const;
export type IssueStatus = (typeof ISSUE_STATUSES)[number];

export interface IssueReport {
  id: string;
  reference: string;
  title: string;
  description: string;
  category: IssueCategory;
  severity: IssueSeverity;
  status: IssueStatus;
  reporterProfileId: string | null;
  reporterName: string | null;
  reporterEmail: string | null;
  reporterRole: string | null;
  pageUrl: string | null;
  userAgent: string | null;
  diagnostics: Record<string, unknown>;
  resolutionNote: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Public issue tracker for anything that needs follow-up outside the app. */
export const GITHUB_ISSUES_URL = "https://github.com/chavansrikar/hostelos/issues";

/** Matches private.issue_report_ref() in migration 0010. */
export function issueReference(id: string): string {
  return `HOS-${id.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}

export function isIssueStatus(value: unknown): value is IssueStatus {
  return typeof value === "string" && (ISSUE_STATUSES as readonly string[]).includes(value);
}
