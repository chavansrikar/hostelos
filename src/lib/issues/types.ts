/**
 * Live issue / suggestion / feedback reports and public website updates.
 * Shared by the public report & feedback pages, the owner inbox and updates
 * manager, and the `/api/issues` + `/api/updates` routes. Persistence lives in
 * Neon (`public.issue_reports`, `public.site_updates`, migrations 0010/0011)
 * or browser storage in demo mode.
 */

export const ISSUE_KINDS = ["issue", "suggestion", "feedback"] as const;
export type IssueKind = (typeof ISSUE_KINDS)[number];

export const ISSUE_CATEGORIES_BY_KIND = {
  issue: ["bug", "error", "data", "access", "performance", "other"],
  suggestion: ["feature", "improvement", "content", "accessibility", "other"],
  feedback: ["experience", "praise", "complaint", "other"],
} as const satisfies Record<IssueKind, readonly string[]>;

export type IssueCategory = (typeof ISSUE_CATEGORIES_BY_KIND)[IssueKind][number];

export const ISSUE_CATEGORIES = [
  "bug",
  "error",
  "data",
  "access",
  "performance",
  "other",
  "feature",
  "improvement",
  "content",
  "accessibility",
  "experience",
  "praise",
  "complaint",
] as const satisfies readonly IssueCategory[];

export const ISSUE_SEVERITIES = ["low", "medium", "high", "critical"] as const;
export type IssueSeverity = (typeof ISSUE_SEVERITIES)[number];

export const ISSUE_STATUSES = ["open", "triaged", "resolved", "closed"] as const;
export type IssueStatus = (typeof ISSUE_STATUSES)[number];

export const SCREENSHOT_ANNOTATION_KINDS = ["arrow", "pin", "circle", "comment"] as const;
export type ScreenshotAnnotationKind = (typeof SCREENSHOT_ANNOTATION_KINDS)[number];

/**
 * An annotation drawn over an attached screenshot. Coordinates are normalized
 * to 0..1 relative to the image width/height so the same annotation renders
 * identically at any display size. `x2`/`y2` are the end point for arrows and
 * the opposite bounding-box corner for circles; `text` is required for
 * comment pins.
 */
export interface ScreenshotAnnotation {
  id: string;
  kind: ScreenshotAnnotationKind;
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  text?: string;
}

export interface IssueScreenshot {
  /** Compressed PNG/JPEG/WebP data URL (validated server-side). */
  imageData: string;
  width: number;
  height: number;
  annotations: ScreenshotAnnotation[];
  createdAt?: string;
  updatedAt?: string;
}

export const ISSUE_FOLLOWUP_KINDS = ["feedback", "suggestion"] as const;
export type IssueFollowupKind = (typeof ISSUE_FOLLOWUP_KINDS)[number];

/** Reporter follow-up added after a report is resolved or closed. */
export interface IssueFollowup {
  id: string;
  kind: IssueFollowupKind;
  body: string;
  authorProfileId: string | null;
  authorName: string | null;
  authorRole: string | null;
  createdAt: string;
}

export const MAX_SCREENSHOT_DATA_URL_CHARS = 1_400_000;
export const MAX_SCREENSHOT_ANNOTATIONS = 40;
export const MAX_SCREENSHOT_COMMENT_CHARS = 200;
export const MAX_FOLLOWUP_CHARS = 1200;

export interface IssueReport {
  id: string;
  reference: string;
  kind: IssueKind;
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
  /** Optional clear correction or clarification supplied by the reporter. */
  correction: string | null;
  userAgent: string | null;
  diagnostics: Record<string, unknown>;
  resolutionNote: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** Optional annotated screenshot (one per report; deleted by the owner after resolution). */
  screenshot: IssueScreenshot | null;
  /** Reporter follow-ups, oldest first (only possible once resolved/closed). */
  followups: IssueFollowup[];
}

/** Public-safe report projection returned by the status lookup (no reporter identity/diagnostics). */
export interface IssueStatusView {
  reference: string;
  kind: IssueKind;
  title: string;
  description: string;
  category: IssueCategory;
  severity: IssueSeverity;
  status: IssueStatus;
  correction: string | null;
  resolutionNote: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  screenshot: IssueScreenshot | null;
  followups: IssueFollowup[];
}

export function isIssueStatusResolved(status: IssueStatus): boolean {
  return status === "resolved" || status === "closed";
}

export function isScreenshotAnnotationKind(value: unknown): value is ScreenshotAnnotationKind {
  return typeof value === "string" && (SCREENSHOT_ANNOTATION_KINDS as readonly string[]).includes(value);
}

export function isIssueFollowupKind(value: unknown): value is IssueFollowupKind {
  return typeof value === "string" && (ISSUE_FOLLOWUP_KINDS as readonly string[]).includes(value);
}

export const SITE_UPDATE_KINDS = ["fix", "improvement", "new"] as const;
export type SiteUpdateKind = (typeof SITE_UPDATE_KINDS)[number];

export const SITE_UPDATE_STATUSES = ["draft", "published"] as const;
export type SiteUpdateStatus = (typeof SITE_UPDATE_STATUSES)[number];

export interface SiteUpdate {
  id: string;
  title: string;
  body: string;
  kind: SiteUpdateKind;
  status: SiteUpdateStatus;
  issueId: string | null;
  issueReference: string | null;
  publishedAt: string | null;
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

export function isIssueKind(value: unknown): value is IssueKind {
  return typeof value === "string" && (ISSUE_KINDS as readonly string[]).includes(value);
}

export function isIssueCategoryForKind(kind: IssueKind, category: string): boolean {
  return (ISSUE_CATEGORIES_BY_KIND[kind] as readonly string[]).includes(category);
}

export function defaultIssueCategory(kind: IssueKind): IssueCategory {
  return ISSUE_CATEGORIES_BY_KIND[kind][0];
}

export function isSiteUpdateKind(value: unknown): value is SiteUpdateKind {
  return typeof value === "string" && (SITE_UPDATE_KINDS as readonly string[]).includes(value);
}

export function isSiteUpdateStatus(value: unknown): value is SiteUpdateStatus {
  return typeof value === "string" && (SITE_UPDATE_STATUSES as readonly string[]).includes(value);
}
