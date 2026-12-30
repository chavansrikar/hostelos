import { z } from "zod";
import { DomainError } from "./errors";
import {
  ACADEMIC_SUBCATEGORIES,
  CANTEEN_CATEGORIES,
  EMERGENCY_TYPES,
  REASON_CATEGORIES,
  STAFF_ROLES,
} from "./types";

const trimmedString = (min: number, max: number, label: string) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(min, `${label} must be at least ${min} characters`)
    .max(max, `${label} must be at most ${max} characters`);

const isoDateString = z
  .string()
  .refine((v) => !Number.isNaN(new Date(v).getTime()), "Enter a valid date and time");

const academicSubcategorySchema = z.enum(ACADEMIC_SUBCATEGORIES as [string, ...string[]]).nullable().optional();

/** Companion student ids: up to 5 unique ids (lead excluded, checked by domain/SQL). */
const memberIdsSchema = z
  .array(z.string().trim().min(1, "Companion selection is invalid").max(80))
  .max(5, "A group can have at most 6 students including the lead")
  .refine((ids) => new Set(ids).size === ids.length, "Each companion can only be added once")
  .optional();

export const exitRequestInputSchema = z.object({
  destination: trimmedString(1, 200, "Destination"),
  reasonCategory: z.enum(REASON_CATEGORIES as [string, ...string[]]),
  academicSubcategory: academicSubcategorySchema,
  reasonText: trimmedString(3, 1000, "Reason"),
  expectedReturnAt: isoDateString,
  notes: z.string().trim().max(500, "Notes must be at most 500 characters").default(""),
  hasPhotoEvidence: z.boolean().default(false),
  isEmergency: z.boolean().default(false),
  memberIds: memberIdsSchema,
});
export type ExitRequestInput = z.infer<typeof exitRequestInputSchema>;

export const draftInputSchema = z.object({
  destination: z.string().trim().max(200).optional(),
  reasonCategory: z.enum(REASON_CATEGORIES as [string, ...string[]]).optional(),
  academicSubcategory: academicSubcategorySchema,
  reasonText: z.string().trim().max(1000).optional(),
  expectedReturnAt: isoDateString.optional(),
  notes: z.string().trim().max(500).optional(),
  hasPhotoEvidence: z.boolean().optional(),
  isEmergency: z.boolean().optional(),
  memberIds: memberIdsSchema,
});
export type DraftInput = z.infer<typeof draftInputSchema>;

/** Location fix sent with a return confirmation (validated again server-side/domain). */
export const locationEvidenceInputSchema = z.object({
  latitude: z.number().finite().min(-90, "Latitude must be between -90 and 90").max(90, "Latitude must be between -90 and 90"),
  longitude: z.number().finite().min(-180, "Longitude must be between -180 and 180").max(180, "Longitude must be between -180 and 180"),
  accuracyM: z.number().finite().min(0, "Accuracy must be non-negative").max(100000, "Accuracy reading is not realistic"),
  capturedAt: isoDateString,
});
export type LocationEvidenceInputParsed = z.infer<typeof locationEvidenceInputSchema>;

/** Manual warden verification override (requires a reason). */
export const manualReturnVerificationSchema = z.object({
  method: z.enum(["geofence", "manual_override", "legacy"]).optional(),
  reason: z.string().trim().max(500).optional(),
  note: z.string().trim().max(500).optional(),
});

export const emergencyReportSchema = z.object({
  type: z.enum(EMERGENCY_TYPES as [string, ...string[]]).default("contact_warden"),
  note: z.string().trim().max(500).optional(),
});

export const emergencyResolveSchema = z.object({
  note: z.string().trim().max(500).optional(),
});

export const geofenceRadiusSchema = z.coerce.number().min(20, "Radius must be at least 20 m").max(5000, "Radius must be at most 5000 m");
export const accuracyThresholdSchema = z.coerce.number().min(10, "Accuracy threshold must be at least 10 m").max(2000, "Accuracy threshold must be at most 2000 m");
export const freshnessThresholdSchema = z.coerce.number().int().min(30, "Freshness threshold must be at least 30 s").max(3600, "Freshness threshold must be at most 3600 s");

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

// ───────────────────────────── assistant monitor + staff ─────────────────────────────

export const createMonitorSchema = z.object({
  fullName: trimmedString(2, 100, "Name"),
  email: z.email("Enter a valid email").max(200),
  phone: z.string().trim().max(30).default(""),
});

export const monitorStatusSchema = z.object({
  profileId: z.string().min(1),
  status: z.enum(["active", "inactive"]),
});

export const staffRoleSchema = z.enum(STAFF_ROLES as [string, ...string[]]);

export const staffCreateSchema = z.object({
  hostelId: z.string().min(1, "Choose a hostel"),
  fullName: trimmedString(2, 100, "Name"),
  role: staffRoleSchema,
  employeeId: z.string().trim().max(40).optional(),
  phone: z.string().trim().max(30).default(""),
});

export const staffPatchSchema = z.object({
  fullName: trimmedString(2, 100, "Name").optional(),
  role: staffRoleSchema.optional(),
  employeeId: z.string().trim().min(1).max(40).optional(),
  phone: z.string().trim().max(30).optional(),
  status: z.enum(["active", "inactive"]).optional(),
  hostelId: z.string().min(1).optional(),
});

// ───────────────────────────── canteen + print modules ─────────────────────────────

export const canteenCategorySchema = z.enum(CANTEEN_CATEGORIES as [string, ...string[]]);

export const canteenPlaceOrderSchema = z.object({
  items: z
    .array(
      z.object({
        menuItemId: z.string().min(1),
        quantity: z.coerce.number().int().min(1, "Quantity must be at least 1").max(20, "Quantity must be at most 20"),
      }),
    )
    .min(1, "Add at least one item to your order")
    .max(20, "An order can have at most 20 lines"),
  note: z.string().trim().max(300, "Note must be at most 300 characters").default(""),
});

export const canteenOrderStatusSchema = z.enum(["placed", "preparing", "ready", "completed", "cancelled"]);

export const canteenOrderStatusUpdateSchema = z.object({
  orderId: z.string().min(1),
  status: z.enum(["preparing", "ready", "completed", "cancelled"]),
});

export const canteenMenuItemSchema = z.object({
  menuItemId: z.string().min(1).optional(),
  name: trimmedString(2, 80, "Item name"),
  category: canteenCategorySchema,
  price: z.coerce.number().int("Price must be a whole number of rupees").min(1, "Price must be at least ₹1").max(5000, "Price must be at most ₹5000"),
  vegetarian: z.boolean().default(true),
});

export const canteenMenuAvailabilitySchema = z.object({
  menuItemId: z.string().min(1),
  available: z.boolean(),
});

export const printColorModeSchema = z.enum(["bw", "color"]);
export const printSidesSchema = z.enum(["single", "double"]);

export const printSubmitSchema = z.object({
  fileName: trimmedString(3, 160, "File name"),
  pages: z.coerce.number().int().min(1, "Pages must be at least 1").max(500, "Pages must be at most 500"),
  copies: z.coerce.number().int().min(1, "Copies must be at least 1").max(50, "Copies must be at most 50"),
  colorMode: printColorModeSchema,
  sides: printSidesSchema,
  notes: z.string().trim().max(300, "Notes must be at most 300 characters").default(""),
});

export const printStatusUpdateSchema = z.object({
  jobId: z.string().min(1),
  status: z.enum(["printing", "ready", "collected", "cancelled"]),
});

export const hostelPatchSchema = z
  .object({
    name: trimmedString(2, 100, "Hostel name").optional(),
    code: trimmedString(2, 12, "Code").optional(),
    type: z.enum(["boys", "girls", "pg", "staff"]).optional(),
    capacity: z.coerce.number().int().min(1).max(5000).optional(),
    address: z.string().trim().max(200).optional(),
    status: z.enum(["active", "archived"]).optional(),
    latitude: z.number().finite().min(-90, "Latitude must be between -90 and 90").max(90, "Latitude must be between -90 and 90").nullable().optional(),
    longitude: z.number().finite().min(-180, "Longitude must be between -180 and 180").max(180, "Longitude must be between -180 and 180").nullable().optional(),
    geofenceRadiusM: geofenceRadiusSchema.optional(),
    accuracyThresholdM: accuracyThresholdSchema.optional(),
    freshnessThresholdS: freshnessThresholdSchema.optional(),
    manualVerificationPolicy: z.enum(["allow_with_reason", "gps_only"]).optional(),
  })
  .superRefine((value, ctx) => {
    const hasLat = value.latitude !== undefined && value.latitude !== null;
    const hasLng = value.longitude !== undefined && value.longitude !== null;
    if (hasLat !== hasLng) {
      ctx.addIssue({
        code: "custom",
        path: [hasLat ? "longitude" : "latitude"],
        message: "Set both latitude and longitude to enable the geofence (or clear both).",
      });
    }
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
  emergencyEscalationMinutes: z.coerce.number().int().min(1).max(240).optional(),
  returnReminderLeadMinutes: z.coerce.number().int().min(5).max(240).optional(),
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

/** Profile photo format — mirrored by the SQL constraint in 0009_profile_avatar.sql. */
export const AVATAR_MAX_LENGTH = 400000;
export const AVATAR_DATA_URL_PATTERN = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
export const avatarUrlSchema = z
  .string()
  .trim()
  .max(AVATAR_MAX_LENGTH, "Profile photo is too large (max 400 KB)")
  .regex(AVATAR_DATA_URL_PATTERN, "Profile photo must be a PNG, JPEG or WebP image")
  .nullable();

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
