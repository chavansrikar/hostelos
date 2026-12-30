import type { IssueKind, IssueSeverity, IssueStatus } from "./types";

/**
 * Presentation helpers shared by the public status page and the owner inbox
 * so badge tones stay consistent across every surface.
 */
export type IssueBadgeTone = "neutral" | "brand" | "info" | "success" | "warning" | "danger" | "violet" | "outline";

export function issueSeverityTone(severity: IssueSeverity): IssueBadgeTone {
  switch (severity) {
    case "critical":
      return "danger";
    case "high":
      return "warning";
    case "medium":
      return "info";
    default:
      return "neutral";
  }
}

export function issueStatusTone(status: IssueStatus): IssueBadgeTone {
  switch (status) {
    case "open":
      return "warning";
    case "triaged":
      return "info";
    case "resolved":
      return "success";
    default:
      return "neutral";
  }
}

export function issueKindTone(kind: IssueKind): IssueBadgeTone {
  switch (kind) {
    case "issue":
      return "warning";
    case "suggestion":
      return "brand";
    default:
      return "violet";
  }
}
