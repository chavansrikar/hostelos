import { z } from "zod";
import { ISSUE_CATEGORIES, ISSUE_SEVERITIES, ISSUE_STATUSES } from "./types";

const trimmed = (min: number, max: number, label: string) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(min, `${label} must be at least ${min} characters`)
    .max(max, `${label} must be at most ${max} characters`);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => (value && value.length > 0 ? value : null));

export const issueSubmitSchema = z.object({
  title: trimmed(3, 140, "Title"),
  description: trimmed(5, 4000, "Description"),
  category: z.enum(ISSUE_CATEGORIES).default("bug"),
  severity: z.enum(ISSUE_SEVERITIES).default("medium"),
  pageUrl: optionalText(500).optional().default(null),
  userAgent: optionalText(500).optional().default(null),
  diagnostics: z
    .record(z.string(), z.unknown())
    .default({})
    .refine((value) => JSON.stringify(value).length <= 6000, "Diagnostics are too large"),
});
export type IssueSubmitInput = z.infer<typeof issueSubmitSchema>;

export const issueUpdateSchema = z.object({
  id: z.string().uuid("A valid issue id is required"),
  status: z.enum(ISSUE_STATUSES),
  /** Omit to keep the existing note; send "" to clear it. */
  note: z.string().trim().max(1000, "Note must be at most 1000 characters").optional(),
});
export type IssueUpdateInput = z.infer<typeof issueUpdateSchema>;

export const issueListQuerySchema = z.object({
  status: z.enum(ISSUE_STATUSES).optional(),
});

/** First validation message from a zod error (for API responses and inline form errors). */
export function firstIssueError(error: z.ZodError): { message: string; field?: string } {
  const issue = error.issues[0];
  return {
    message: issue?.message ?? "Please check the submitted values.",
    field: issue?.path?.[0] != null ? String(issue.path[0]) : undefined,
  };
}
