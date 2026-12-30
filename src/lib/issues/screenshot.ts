import type {
  IssueReport,
  IssueScreenshot,
  IssueStatusView,
  ScreenshotAnnotation,
} from "./types";

/**
 * Pure helpers shared by the screenshot annotator, the read-only screenshot
 * viewer, the public status page and their tests. Kept free of React/DOM so
 * the same logic runs in unit tests and on the server.
 */

/** Clamps a normalized coordinate into the 0..1 range (non-finite -> 0). */
export function clampNormalizedCoordinate(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/** Generates a stable-enough id for a new annotation (crypto UUID when available). */
export function createAnnotationId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Builds a pin annotation at a normalized point. */
export function createPinAnnotation(x: number, y: number, id: string = createAnnotationId()): ScreenshotAnnotation {
  return { id, kind: "pin", x: clampNormalizedCoordinate(x), y: clampNormalizedCoordinate(y) };
}

/** Builds an arrow or circle annotation from a normalized start/end point. */
export function createLineAnnotation(
  kind: "arrow" | "circle",
  x: number,
  y: number,
  x2: number,
  y2: number,
  id: string = createAnnotationId(),
): ScreenshotAnnotation {
  return {
    id,
    kind,
    x: clampNormalizedCoordinate(x),
    y: clampNormalizedCoordinate(y),
    x2: clampNormalizedCoordinate(x2),
    y2: clampNormalizedCoordinate(y2),
  };
}

/** Builds a comment annotation anchored at a normalized point. */
export function createCommentAnnotation(
  x: number,
  y: number,
  text: string,
  id: string = createAnnotationId(),
): ScreenshotAnnotation {
  return {
    id,
    kind: "comment",
    x: clampNormalizedCoordinate(x),
    y: clampNormalizedCoordinate(y),
    text: text.trim(),
  };
}

/**
 * Projects a full issue report into the public-safe status view shape. Used by
 * demo mode where the status page reads localStorage directly, mirroring the
 * server-side `get_issue_report_status` projection (no reporter identity,
 * email, user agent or diagnostics).
 */
export function projectIssueStatusView(report: IssueReport): IssueStatusView {
  return {
    reference: report.reference,
    kind: report.kind,
    title: report.title,
    description: report.description,
    category: report.category,
    severity: report.severity,
    status: report.status,
    correction: report.correction,
    resolutionNote: report.resolutionNote,
    resolvedAt: report.resolvedAt,
    createdAt: report.createdAt,
    updatedAt: report.updatedAt,
    screenshot: report.screenshot,
    followups: report.followups,
  };
}

/** Returns a copy of the screenshot with its annotations replaced (immutable update). */
export function withScreenshot(
  screenshot: IssueScreenshot,
  annotations: ScreenshotAnnotation[],
): IssueScreenshot {
  return { ...screenshot, annotations };
}
