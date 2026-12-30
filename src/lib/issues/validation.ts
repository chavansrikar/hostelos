import { z } from "zod";
import {
  ISSUE_CATEGORIES,
  ISSUE_FOLLOWUP_KINDS,
  ISSUE_KINDS,
  ISSUE_SEVERITIES,
  ISSUE_STATUSES,
  MAX_FOLLOWUP_CHARS,
  MAX_SCREENSHOT_ANNOTATIONS,
  MAX_SCREENSHOT_COMMENT_CHARS,
  MAX_SCREENSHOT_DATA_URL_CHARS,
  SCREENSHOT_ANNOTATION_KINDS,
  SITE_UPDATE_KINDS,
  SITE_UPDATE_STATUSES,
} from "./types";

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

const SCREENSHOT_DATA_URL = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

const normalizedCoordinate = z
  .number({ error: "Annotation coordinates must be numbers" })
  .finite()
  .min(0, "Annotation coordinates must be between 0 and 1")
  .max(1, "Annotation coordinates must be between 0 and 1");

export const screenshotAnnotationSchema = z
  .object({
    id: z.string().trim().min(1, "Annotation id is required").max(64),
    kind: z.enum(SCREENSHOT_ANNOTATION_KINDS),
    x: normalizedCoordinate,
    y: normalizedCoordinate,
    x2: normalizedCoordinate.optional(),
    y2: normalizedCoordinate.optional(),
    text: z.string().trim().max(MAX_SCREENSHOT_COMMENT_CHARS, "Comment text is too long").optional(),
  })
  .superRefine((annotation, ctx) => {
    if (annotation.kind === "arrow" || annotation.kind === "circle") {
      if (annotation.x2 === undefined || annotation.y2 === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["x2"],
          message: "This annotation needs an end point.",
        });
      }
    }
    if (annotation.kind === "comment" && (!annotation.text || annotation.text.length === 0)) {
      ctx.addIssue({
        code: "custom",
        path: ["text"],
        message: "Comment annotations need text.",
      });
    }
  });

export const issueScreenshotSchema = z.object({
  imageData: z
    .string({ error: "Screenshot image is required" })
    .trim()
    .min(1, "Screenshot image is required")
    .max(MAX_SCREENSHOT_DATA_URL_CHARS, "Screenshot is too large")
    .regex(SCREENSHOT_DATA_URL, "Screenshot must be a PNG, JPEG or WebP data URL"),
  width: z.number().int().min(1).max(10000),
  height: z.number().int().min(1).max(10000),
  annotations: z
    .array(screenshotAnnotationSchema)
    .max(MAX_SCREENSHOT_ANNOTATIONS, "At most 40 annotations are allowed")
    .default([]),
});

export const issueSubmitSchema = z
  .object({
    kind: z.enum(ISSUE_KINDS).default("issue"),
    title: trimmed(3, 140, "Title"),
    description: trimmed(5, 4000, "Description"),
    category: z.enum(ISSUE_CATEGORIES).default("bug"),
    severity: z.enum(ISSUE_SEVERITIES).default("medium"),
    pageUrl: optionalText(500).optional().default(null),
    correction: optionalText(2000).optional().default(null),
    userAgent: optionalText(500).optional().default(null),
    screenshot: issueScreenshotSchema
      .nullish()
      .transform((value) => value ?? null),
    diagnostics: z
      .record(z.string(), z.unknown())
      .default({})
      .refine((value) => JSON.stringify(value).length <= 6000, "Diagnostics are too large"),
  })
  .superRefine((value, ctx) => {
    const allowed = {
      issue: ["bug", "error", "data", "access", "performance", "other"],
      suggestion: ["feature", "improvement", "content", "accessibility", "other"],
      feedback: ["experience", "praise", "complaint", "other"],
    } as const;
    if (!(allowed[value.kind] as readonly string[]).includes(value.category)) {
      ctx.addIssue({
        code: "custom",
        path: ["category"],
        message: "Choose a category that matches the selected type.",
      });
    }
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
  kind: z.enum(ISSUE_KINDS).optional(),
});

export const siteUpdateSchema = z.object({
  id: z
    .string()
    .uuid("A valid update id is required")
    .nullish()
    .transform((value) => value ?? null),
  title: trimmed(3, 140, "Title"),
  body: trimmed(5, 4000, "Body"),
  kind: z.enum(SITE_UPDATE_KINDS).default("improvement"),
  status: z.enum(SITE_UPDATE_STATUSES).default("draft"),
  issueId: z
    .string()
    .trim()
    .nullish()
    .transform((value) => (value ? value : null))
    .refine((value) => value === null || z.string().uuid().safeParse(value).success, "Select a valid report"),
});
export type SiteUpdateInput = z.infer<typeof siteUpdateSchema>;

export const siteUpdateDeleteSchema = z.object({
  id: z.string().uuid("A valid update id is required"),
});

export const updatesListQuerySchema = z.object({
  scope: z.enum(["public", "owner"]).default("public"),
});

const issueReferenceSchema = z
  .string()
  .trim()
  .transform((value) => value.toUpperCase())
  .pipe(
    z
      .string()
      .regex(/^HOS-[0-9A-F]{8}$/, "Enter a valid report reference like HOS-1A2B3C4D"),
  );

export const issueStatusQuerySchema = z.object({
  reference: issueReferenceSchema,
});

export const issueFollowupSchema = z.object({
  reference: issueReferenceSchema,
  kind: z.enum(ISSUE_FOLLOWUP_KINDS).default("feedback"),
  body: trimmed(3, MAX_FOLLOWUP_CHARS, "Follow-up"),
});
export type IssueFollowupInput = z.infer<typeof issueFollowupSchema>;

export const issueScreenshotDeleteSchema = z.object({
  issueId: z.string().uuid("A valid issue id is required"),
});

/** First validation message from a zod error (for API responses and inline form errors). */
export function firstIssueError(error: z.ZodError): { message: string; field?: string } {
  const issue = error.issues[0];
  return {
    message: issue?.message ?? "Please check the submitted values.",
    field: issue?.path?.[0] != null ? String(issue.path[0]) : undefined,
  };
}
