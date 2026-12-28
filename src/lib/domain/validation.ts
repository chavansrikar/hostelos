import { z } from "zod";
import { DomainError } from "./errors";
import { REASON_CATEGORIES } from "./types";

const trimmedString = (min: number, max: number, label: string) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(min, `${label} must be at least ${min} characters`)
    .max(max, `${label} must be at most ${max} characters`);

const isoDateString = z
  .string()
  .refine((v) => !Number.isNaN(new Date(v).getTime()), "Enter a valid date and time");

export const exitRequestInputSchema = z.object({
  destination: trimmedString(1, 200, "Destination"),
  reasonCategory: z.enum(REASON_CATEGORIES as [string, ...string[]]),
  reasonText: trimmedString(3, 1000, "Reason"),
  expectedReturnAt: isoDateString,
  notes: z.string().trim().max(500, "Notes must be at most 500 characters").default(""),
  hasPhotoEvidence: z.boolean().default(false),
  isEmergency: z.boolean().default(false),
});
export type ExitRequestInput = z.infer<typeof exitRequestInputSchema>;

export const draftInputSchema = z.object({
  destination: z.string().trim().max(200).optional(),
  reasonCategory: z.enum(REASON_CATEGORIES as [string, ...string[]]).optional(),
  reasonText: z.string().trim().max(1000).optional(),
  expectedReturnAt: isoDateString.optional(),
  notes: z.string().trim().max(500).optional(),
  hasPhotoEvidence: z.boolean().optional(),
  isEmergency: z.boolean().optional(),
});
export type DraftInput = z.infer<typeof draftInputSchema>;

export const CORRECTION_FIELDS = [
  "destination",
  "reasonText",
  "expectedReturnAt",
  "notes",
] as const;

export const correctionPatchSchema = z
  .object({
    destination: trimmedString(1, 200, "Destination").optional(),
    reasonText: trimmedString(3, 1000, "Reason").optional(),
    expectedReturnAt: isoDateString.optional(),
    notes: z.string().trim().max(500, "Notes").optional(),
  })
  .strict();

export const correctionRequestSchema = z.object({
  reason: trimmedString(10, 1000, "Reason"),
  proposedChanges: correctionPatchSchema.refine(
    (p) => Object.keys(p).length > 0,
    "Choose at least one field to correct",
  ),
});

export const wardenCreateSchema = z.object({
  fullName: trimmedString(2, 100, "Name"),
  email: z.email("Enter a valid email").max(200),
  employeeId: z.string().trim().max(40).optional(),
  hostelIds: z.array(z.string()).default([]),
});

export const hostelCreateSchema = z.object({
  name: trimmedString(2, 100, "Hostel name"),
  code: trimmedString(2, 12, "Code").regex(/^[A-Za-z0-9-]+$/, "Code may contain letters, numbers and hyphens only"),
  type: z.enum(["boys", "girls", "pg", "staff"]),
  capacity: z.coerce.number().int().min(1, "Capacity must be at least 1").max(5000),
  campusId: z.string().min(1),
  address: z.string().trim().max(200).default(""),
});

export const hostelPatchSchema = z.object({
  name: trimmedString(2, 100, "Hostel name").optional(),
  code: trimmedString(2, 12, "Code").optional(),
  type: z.enum(["boys", "girls", "pg", "staff"]).optional(),
  capacity: z.coerce.number().int().min(1).max(5000).optional(),
  address: z.string().trim().max(200).optional(),
  status: z.enum(["active", "archived"]).optional(),
});

export const studentCreateSchema = z.object({
  fullName: trimmedString(2, 100, "Name"),
  rollNo: trimmedString(3, 30, "Roll number"),
  departmentId: z.string().min(1, "Choose a department"),
  year: z.coerce.number().int().min(1).max(6),
  hostelId: z.string().min(1, "Choose a hostel"),
  roomId: z.string().nullable().optional(),
  email: z.email("Enter a valid email").optional(),
});

export const settingsPatchSchema = z.object({
  graceMinutes: z.coerce.number().int().min(0).max(240).optional(),
  maxActiveRequests: z.coerce.number().int().min(1).max(3).optional(),
  emergencyRequiresApproval: z.boolean().optional(),
  retentionDays: z.coerce.number().int().min(30).max(3650).optional(),
  approvalSlaMinutes: z.coerce.number().int().min(5).max(1440).optional(),
});

export const preferencesPatchSchema = z.object({
  language: z.enum(["en", "te", "hi"]).optional(),
  wardenMode: z.enum(["easy", "advanced"]).optional(),
  largeText: z.boolean().optional(),
  highContrast: z.boolean().optional(),
  reducedMotion: z.boolean().optional(),
  voiceGuidance: z.boolean().optional(),
  audioFeedback: z.boolean().optional(),
  tutorialsSeen: z.array(z.string()).optional(),
});

/** Parses with zod and converts failures into typed DomainErrors. */
export function parseOrThrow<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    const field = issue?.path?.length ? String(issue.path[0]) : undefined;
    throw new DomainError("VALIDATION", issue?.message ?? "Invalid input", field);
  }
  return result.data;
}

/** Validates a full exit request input including business rules that depend on `now`. */
export function validateExitRequest(input: unknown, now: Date): ExitRequestInput {
  const data = parseOrThrow(exitRequestInputSchema, input) as ExitRequestInput;
  if (data.isEmergency && data.reasonText.trim().length < 3) {
    throw new DomainError("VALIDATION", "Please explain the emergency so the warden can help.", "reasonText");
  }
  if (new Date(data.expectedReturnAt).getTime() <= now.getTime()) {
    throw new DomainError("VALIDATION", "Expected return must be in the future.", "expectedReturnAt");
  }
  // Guard against absurdly long permissions (> 30 days) — institutional policy may adjust.
  const maxMs = 30 * 24 * 3600 * 1000;
  if (new Date(data.expectedReturnAt).getTime() - now.getTime() > maxMs) {
    throw new DomainError("VALIDATION", "Expected return cannot be more than 30 days away.", "expectedReturnAt");
  }
  return data;
}
