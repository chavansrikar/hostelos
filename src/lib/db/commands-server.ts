import { z } from "zod";
import type { PoolClient } from "pg";
import { DomainError } from "@/lib/domain/errors";
import type { Command } from "@/lib/data/commands";
import type { CorrectionPatch } from "@/lib/domain/types";
import {
  avatarUrlSchema,
  canteenMenuItemSchema,
  canteenPlaceOrderSchema,
  createMonitorSchema,
  draftInputSchema,
  exitRequestInputSchema,
  hostelCreateSchema,
  hostelPatchSchema,
  monitorStatusSchema,
  parseOrThrow,
  printSubmitSchema,
  staffCreateSchema,
  staffRoleSchema,
  studentCreateSchema,
  wardenCreateSchema,
} from "@/lib/domain/validation";

/** Tables whose INSERTs adopt optimistic client-generated IDs via private.apply_client_id(). */
export const CLIENT_ID_TABLES = [
  "exit_requests",
  "hostels",
  "profiles",
  "wardens",
  "students",
  "correction_requests",
  "emergency_events",
  "institution_holidays",
  "hostel_announcements",
  "staff_members",
  "canteen_menu_items",
  "canteen_orders",
  "print_jobs",
] as const;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function uuidOrNull(value: string | null | undefined): string | null {
  return typeof value === "string" && UUID_RE.test(value) ? value : null;
}

export function sanitizeClientIds(input: unknown): Record<string, string> {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const out: Record<string, string> = {};
  for (const table of CLIENT_ID_TABLES) {
    const value = (input as Record<string, unknown>)[table];
    if (typeof value === "string" && UUID_RE.test(value)) out[table] = value;
  }
  return out;
}

// ───────────────────────────── runtime command schemas ─────────────────────────────

const idSchema = z.string().min(1).max(100);
const versionSchema = z.coerce.number().int().min(1);

const wardenPatchSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  employeeId: z.string().trim().min(1).max(40).optional(),
  hostelIds: z.array(idSchema).optional(),
  status: z.enum(["active", "inactive"]).optional(),
  trainingCompleted: z.boolean().optional(),
  responsibilities: z
    .array(
      z.object({
        hostelId: idSchema,
        floors: z.array(z.string().trim().min(1).max(60)).max(20),
      }),
    )
    .max(20)
    .optional(),
});

const studentPatchSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  email: z.email().max(200).optional(),
  phone: z.string().trim().max(30).optional(),
  departmentId: idSchema.optional(),
  year: z.coerce.number().int().min(1).max(6).optional(),
  hostelId: idSchema.optional(),
  roomId: idSchema.nullable().optional(),
  status: z.enum(["active", "inactive"]).optional(),
});

const institutionPatchSchema = z.object({
  name: z.string().trim().min(2).max(150).optional(),
  shortName: z.string().trim().min(2).max(20).optional(),
  timezone: z
    .string()
    .refine((tz) => {
      try {
        new Intl.DateTimeFormat("en-US", { timeZone: tz }).format(new Date());
        return true;
      } catch {
        return false;
      }
    }, "Enter a valid IANA timezone (e.g. Asia/Kolkata)")
    .optional(),
  academicYear: z.string().trim().min(2).max(20).optional(),
  address: z.string().trim().max(300).optional(),
});

const settingsPatchSchema = z.object({
  graceMinutes: z.coerce.number().int().min(0).max(240).optional(),
  maxActiveRequests: z.coerce.number().int().min(1).max(3).optional(),
  emergencyRequiresApproval: z.boolean().optional(),
  retentionDays: z.coerce.number().int().min(30).max(3650).optional(),
  approvalSlaMinutes: z.coerce.number().int().min(5).max(1440).optional(),
  emergencyEscalationMinutes: z.coerce.number().int().min(1).max(240).optional(),
  returnReminderLeadMinutes: z.coerce.number().int().min(5).max(240).optional(),
  notificationRules: z
    .object({
      overdueAlerts: z.boolean().optional(),
      pendingAlerts: z.boolean().optional(),
      emergencyAlerts: z.boolean().optional(),
      dailyDigest: z.boolean().optional(),
    })
    .optional(),
});

const holidaySchema = z.object({
  name: z.string().trim().min(2).max(120),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
});

const announceSchema = z.object({
  title: z.string().trim().min(3).max(120),
  body: z.string().trim().min(5).max(2000),
  hostelId: idSchema.nullable().optional(),
  pinned: z.boolean().optional(),
});

const staffPatchRuntimeSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  role: staffRoleSchema.optional(),
  employeeId: z.string().trim().min(1).max(40).optional(),
  phone: z.string().trim().max(30).optional(),
  status: z.enum(["active", "inactive"]).optional(),
  hostelId: idSchema.optional(),
});

const locationSchema = z.object({
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
  accuracyM: z.number().finite().min(0).max(100000),
  capturedAt: z.string().min(1),
});

export const COMMAND_SCHEMA = z.discriminatedUnion("type", [
  z.object({ type: z.literal("request.saveDraft"), input: draftInputSchema }),
  z.object({ type: z.literal("request.submit"), input: exitRequestInputSchema }),
  z.object({
    type: z.literal("request.resubmit"),
    requestId: idSchema,
    expectedVersion: versionSchema,
    input: exitRequestInputSchema,
  }),
  z.object({
    type: z.literal("request.cancel"),
    requestId: idSchema,
    expectedVersion: versionSchema,
    reason: z.string().max(500).optional(),
  }),
  z.object({
    type: z.literal("request.approve"),
    requestId: idSchema,
    expectedVersion: versionSchema,
    note: z.string().max(500).optional(),
  }),
  z.object({
    type: z.literal("request.reject"),
    requestId: idSchema,
    expectedVersion: versionSchema,
    note: z.string().min(3).max(500),
  }),
  z.object({
    type: z.literal("request.clarify"),
    requestId: idSchema,
    expectedVersion: versionSchema,
    note: z.string().min(3).max(500),
  }),
  z.object({
    type: z.literal("movement.verifyExit"),
    requestId: idSchema,
    expectedVersion: versionSchema,
  }),
  z.object({
    type: z.literal("movement.confirmReturn"),
    requestId: idSchema,
    expectedVersion: versionSchema,
    location: locationSchema.optional(),
  }),
  z.object({
    type: z.literal("movement.verifyReturn"),
    requestId: idSchema,
    expectedVersion: versionSchema,
    method: z.enum(["geofence", "manual_override", "legacy"]).optional(),
    reason: z.string().max(500).optional(),
    note: z.string().max(500).optional(),
  }),
  z.object({ type: z.literal("system.sweepOverdue") }),
  z.object({
    type: z.literal("correction.request"),
    requestId: idSchema,
    reason: z.string().trim().min(10).max(1000),
    proposedChanges: z
      .object({
        destination: z.string().trim().min(1).max(200).optional(),
        reasonText: z.string().trim().min(3).max(1000).optional(),
        expectedReturnAt: z.string().min(1).optional(),
        notes: z.string().trim().max(500).optional(),
      })
      .strict(),
  }),
  z.object({
    type: z.literal("correction.review"),
    correctionId: idSchema,
    approve: z.boolean(),
    note: z.string().max(500).optional(),
  }),
  z.object({ type: z.literal("admin.createHostel"), input: hostelCreateSchema }),
  z.object({ type: z.literal("admin.updateHostel"), hostelId: idSchema, patch: hostelPatchSchema }),
  z.object({ type: z.literal("admin.archiveHostel"), hostelId: idSchema, archived: z.boolean() }),
  z.object({ type: z.literal("admin.createWarden"), input: wardenCreateSchema }),
  z.object({ type: z.literal("admin.updateWarden"), wardenId: idSchema, patch: wardenPatchSchema }),
  z.object({ type: z.literal("admin.setWardenHostels"), wardenId: idSchema, hostelIds: z.array(idSchema) }),
  z.object({ type: z.literal("admin.resetWardenAccess"), wardenId: idSchema }),
  z.object({ type: z.literal("admin.createStudent"), input: studentCreateSchema }),
  z.object({ type: z.literal("admin.updateStudent"), studentId: idSchema, patch: studentPatchSchema }),
  z.object({ type: z.literal("admin.assignRoom"), studentId: idSchema, roomId: idSchema.nullable() }),
  z.object({ type: z.literal("admin.updateSettings"), patch: settingsPatchSchema }),
  z.object({ type: z.literal("admin.updateInstitution"), patch: institutionPatchSchema }),
  z.object({ type: z.literal("admin.addHoliday"), name: holidaySchema.shape.name, date: holidaySchema.shape.date }),
  z.object({ type: z.literal("admin.removeHoliday"), holidayId: idSchema }),
  z.object({
    type: z.literal("admin.announce"),
    title: announceSchema.shape.title,
    body: announceSchema.shape.body,
    hostelId: idSchema.nullable().optional(),
    pinned: z.boolean().optional(),
  }),
  z.object({ type: z.literal("admin.createMonitor"), input: createMonitorSchema }),
  z.object({
    type: z.literal("admin.setMonitorStatus"),
    profileId: idSchema,
    status: monitorStatusSchema.shape.status,
  }),
  z.object({ type: z.literal("admin.createStaff"), input: staffCreateSchema }),
  z.object({
    type: z.literal("admin.generateStaff"),
    hostelId: idSchema,
    role: staffRoleSchema,
  }),
  z.object({ type: z.literal("admin.updateStaff"), staffId: idSchema, patch: staffPatchRuntimeSchema }),
  z.object({ type: z.literal("admin.assignStaff"), staffId: idSchema, hostelId: idSchema }),
  z.object({ type: z.literal("admin.generateWardens"), hostelId: idSchema }),
  z.object({ type: z.literal("canteen.placeOrder"), input: canteenPlaceOrderSchema }),
  z.object({
    type: z.literal("canteen.updateOrderStatus"),
    orderId: idSchema,
    status: z.enum(["preparing", "ready", "completed", "cancelled"]),
  }),
  z.object({ type: z.literal("canteen.saveMenuItem"), input: canteenMenuItemSchema }),
  z.object({
    type: z.literal("canteen.setMenuItemAvailability"),
    menuItemId: idSchema,
    available: z.boolean(),
  }),
  z.object({ type: z.literal("print.submitJob"), input: printSubmitSchema }),
  z.object({
    type: z.literal("print.updateJobStatus"),
    jobId: idSchema,
    status: z.enum(["printing", "ready", "collected", "cancelled"]),
  }),
  z.object({ type: z.literal("notification.markRead"), notificationId: idSchema }),
  z.object({ type: z.literal("notification.markAllRead") }),
  z.object({
    type: z.literal("preferences.update"),
    patch: z
      .object({
        language: z.enum(["en", "te", "hi"]).optional(),
        wardenMode: z.enum(["easy", "advanced"]).optional(),
        largeText: z.boolean().optional(),
        highContrast: z.boolean().optional(),
        reducedMotion: z.boolean().optional(),
        voiceGuidance: z.boolean().optional(),
        audioFeedback: z.boolean().optional(),
        tutorialsSeen: z.array(z.string()).optional(),
      })
      .strict(),
  }),
  z.object({
    type: z.literal("emergency.report"),
    emergencyType: z.enum(["medical", "family", "safety", "contact_warden"]).optional(),
    note: z.string().max(500).optional(),
  }),
  z.object({
    type: z.literal("emergency.acknowledge"),
    emergencyId: idSchema,
    note: z.string().max(500).optional(),
  }),
  z.object({
    type: z.literal("emergency.resolve"),
    emergencyId: idSchema,
    note: z.string().max(500).optional(),
  }),
  z.object({ type: z.literal("profile.updateAvatar"), dataUrl: avatarUrlSchema }),
  z.object({ type: z.literal("auth.recordSignIn") }),
]);

export function parseCommand(input: unknown): Command {
  const result = COMMAND_SCHEMA.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new DomainError(
      "VALIDATION",
      issue?.message ?? "Invalid command",
      issue?.path?.length ? String(issue.path[issue.path.length - 1]) : undefined,
    );
  }
  return result.data as unknown as Command;
}

/** Correction patches are persisted snake_case in Postgres. */
function snakeCorrectionPatch(patch: Partial<CorrectionPatch>): Record<string, string> {
  const out: Record<string, string> = {};
  if (patch.destination !== undefined) out.destination = patch.destination;
  if (patch.reasonText !== undefined) out.reason_text = patch.reasonText;
  if (patch.expectedReturnAt !== undefined) out.expected_return_at = patch.expectedReturnAt;
  if (patch.notes !== undefined) out.notes = patch.notes;
  return out;
}

export type ProvisionAction =
  | { kind: "create"; role: "warden" | "student" | "monitor"; profileId: string }
  | { kind: "reset"; profileId: string };

export interface CommandOutcome {
  provision: ProvisionAction[];
}

async function one(client: PoolClient, sql: string, params: unknown[] = []): Promise<Record<string, unknown>> {
  const { rows } = await client.query(sql, params);
  return rows[0] ?? {};
}

function cleanResponsibilities(
  rows: { hostelId: string; floors: string[] }[],
  allowed: Set<string>,
): { hostelId: string; floors: string[] }[] {
  const byHostel = new Map<string, string[]>();
  for (const item of rows) {
    if (!allowed.has(item.hostelId)) {
      throw new DomainError(
        "VALIDATION",
        "Floor/block responsibilities must belong to a hostel assigned to this warden.",
        "responsibilities",
      );
    }
    const floors = Array.from(new Set(item.floors.map((f) => f.trim()).filter(Boolean)));
    if (floors.length > 0) byHostel.set(item.hostelId, floors);
  }
  return Array.from(byHostel.entries()).map(([hostelId, floors]) => ({ hostelId, floors }));
}

/**
 * Executes one validated client Command through SECURITY DEFINER RPCs inside an
 * already-authenticated `withUserContext` transaction. Mirrors the client
 * reducer contract so optimistic state converges on the authoritative snapshot.
 */
export async function executeCommand(
  client: PoolClient,
  profileId: string,
  command: Command,
  clientIds: Record<string, string> = {},
): Promise<CommandOutcome> {
  void profileId;
  const ids = sanitizeClientIds(clientIds);
  if (Object.keys(ids).length > 0) {
    await client.query("select set_config('hostelos.client_ids', $1, true)", [JSON.stringify(ids)]);
  }
  const provision: ProvisionAction[] = [];

  switch (command.type) {
    case "auth.recordSignIn": {
      await one(client, "select public.record_sign_in() as ok");
      break;
    }

    case "preferences.update": {
      await one(client, "select (public.preferences_update($1::jsonb)).profile_id as profile_id", [
        JSON.stringify(command.patch ?? {}),
      ]);
      break;
    }

    case "profile.updateAvatar": {
      const dataUrl = parseOrThrow(avatarUrlSchema, command.dataUrl);
      await one(client, "select (public.update_my_avatar($1::text)).id as id", [dataUrl]);
      break;
    }

    case "notification.markRead": {
      await one(client, "select (public.notification_mark_read($1::uuid)).id as id", [command.notificationId]);
      break;
    }

    case "notification.markAllRead": {
      await one(client, "select public.notification_mark_all_read() as updated");
      break;
    }

    case "request.saveDraft": {
      const input = command.input ?? {};
      await one(
        client,
        `select (public.save_exit_draft_v2($1::text, $2::public.reason_category, $3::text, $4::timestamptz,
           $5::text, $6::boolean, $7::boolean, $8::text, $9::uuid[])).id as id`,
        [
          input.destination ?? null,
          input.reasonCategory ?? null,
          input.reasonText ?? null,
          input.expectedReturnAt ?? null,
          input.notes ?? null,
          input.hasPhotoEvidence ?? null,
          input.isEmergency ?? null,
          input.academicSubcategory ?? null,
          input.memberIds ?? null,
        ],
      );
      break;
    }

    case "request.submit": {
      const input = command.input;
      await one(
        client,
        `select (public.submit_exit_request_v3($1::text, $2::public.reason_category, $3::text, $4::timestamptz,
           $5::text, $6::boolean, $7::text, $8::boolean, $9::text, $10::uuid[])).id as id`,
        [
          input.destination,
          input.reasonCategory,
          input.reasonText,
          input.expectedReturnAt,
          input.notes ?? null,
          input.hasPhotoEvidence ?? false,
          null,
          input.isEmergency ?? false,
          input.academicSubcategory ?? null,
          input.memberIds ?? [],
        ],
      );
      break;
    }

    case "request.resubmit": {
      const input = command.input;
      await one(
        client,
        `select (public.resubmit_exit_request_v2($1::uuid, $2::integer, $3::text, $4::public.reason_category,
           $5::text, $6::timestamptz, $7::text, $8::boolean, $9::boolean, $10::text, $11::uuid[])).id as id`,
        [
          command.requestId,
          command.expectedVersion,
          input.destination,
          input.reasonCategory,
          input.reasonText,
          input.expectedReturnAt,
          input.notes ?? null,
          input.hasPhotoEvidence ?? false,
          input.isEmergency ?? false,
          input.academicSubcategory ?? null,
          input.memberIds ?? null,
        ],
      );
      break;
    }

    case "request.cancel": {
      await one(client, "select (public.cancel_exit_request($1::uuid, $2::integer, $3::text)).id as id", [
        command.requestId,
        command.expectedVersion,
        command.reason ?? null,
      ]);
      break;
    }

    case "request.approve":
    case "request.reject":
    case "request.clarify": {
      const decision = command.type === "request.approve" ? "approve" : command.type === "request.reject" ? "reject" : "clarify";
      await one(
        client,
        "select (public.decide_exit_request($1::uuid, $2::integer, $3::text, $4::text)).id as id",
        [command.requestId, command.expectedVersion, decision, command.note ?? null],
      );
      break;
    }

    case "movement.verifyExit": {
      await one(client, "select (public.verify_exit($1::uuid, $2::integer)).id as id", [
        command.requestId,
        command.expectedVersion,
      ]);
      break;
    }

    case "movement.confirmReturn": {
      await one(client, "select (public.confirm_return($1::uuid, $2::integer, $3::jsonb)).id as id", [
        command.requestId,
        command.expectedVersion,
        command.location ? JSON.stringify(command.location) : null,
      ]);
      break;
    }

    case "movement.verifyReturn": {
      const method = command.method === "geofence" || command.method === "manual_override" ? command.method : null;
      const reason = (command.reason ?? "").trim();
      const note = (command.note ?? "").trim();
      const combined = reason ? (note ? `${reason} — ${note}` : reason) : null;
      await one(client, "select (public.verify_return($1::uuid, $2::integer, $3::text, $4::text)).id as id", [
        command.requestId,
        command.expectedVersion,
        method,
        combined,
      ]);
      break;
    }

    case "system.sweepOverdue": {
      await one(client, "select public.sweep_overdue() as swept");
      break;
    }

    case "correction.request": {
      await one(
        client,
        "select (public.request_correction($1::uuid, $2::text, $3::jsonb)).id as id",
        [command.requestId, command.reason, JSON.stringify(snakeCorrectionPatch(command.proposedChanges))],
      );
      break;
    }

    case "correction.review": {
      await one(client, "select (public.review_correction($1::uuid, $2::boolean, $3::text)).id as id", [
        command.correctionId,
        command.approve,
        command.note ?? null,
      ]);
      break;
    }

    case "admin.createHostel": {
      const input = parseOrThrow(hostelCreateSchema, command.input);
      await one(
        client,
        `select (public.manager_create_hostel($1::uuid, $2::text, $3::text, $4::text, $5::integer, $6::text, $7::text)).id as id`,
        [input.campusId, input.name, input.code, input.type, input.capacity, input.address ?? "", input.type],
      );
      break;
    }

    case "admin.updateHostel": {
      const patch = parseOrThrow(hostelPatchSchema, command.patch);
      const clearGeofence = patch.latitude === null && patch.longitude === null;
      await one(
        client,
        `select (public.manager_update_hostel($1::uuid, $2::text, $3::text, $4::text, $5::integer, $6::text,
           $7::text, $8::text, $9::double precision, $10::double precision, $11::integer, $12::integer,
           $13::integer, $14::text, $15::boolean)).id as id`,
        [
          command.hostelId,
          patch.name ?? null,
          patch.code ?? null,
          patch.type ?? null,
          patch.capacity ?? null,
          patch.address ?? null,
          patch.status ?? null,
          patch.type ?? null,
          patch.latitude != null ? patch.latitude : null,
          patch.longitude != null ? patch.longitude : null,
          patch.geofenceRadiusM ?? null,
          patch.accuracyThresholdM ?? null,
          patch.freshnessThresholdS ?? null,
          patch.manualVerificationPolicy ?? null,
          clearGeofence,
        ],
      );
      break;
    }

    case "admin.archiveHostel": {
      await one(client, "select (public.manager_archive_hostel($1::uuid, $2::boolean)).id as id", [
        command.hostelId,
        command.archived,
      ]);
      break;
    }

    case "admin.createWarden": {
      const input = parseOrThrow(wardenCreateSchema, command.input);
      const profileId = uuidOrNull(ids.profiles);
      const row = await one(
        client,
        `select (public.manager_create_warden($1::text, $2::text, $3::text, $4::uuid[], $5::uuid)).profile_id as profile_id`,
        [input.fullName, input.email, input.employeeId?.trim() || null, input.hostelIds ?? [], profileId],
      );
      const createdProfileId = String(row.profile_id ?? profileId ?? "");
      if (createdProfileId) provision.push({ kind: "create", role: "warden", profileId: createdProfileId });
      break;
    }

    case "admin.updateWarden": {
      const patch = parseOrThrow(wardenPatchSchema, command.patch);
      let responsibilities: { hostelId: string; floors: string[] }[] | null = null;
      if (patch.responsibilities !== undefined) {
        let allowed: Set<string>;
        if (patch.hostelIds !== undefined) {
          allowed = new Set(patch.hostelIds);
        } else {
          const { rows } = await client.query<{ hostel_id: string }>(
            "select hostel_id from public.hostel_wardens where warden_id = $1::uuid",
            [command.wardenId],
          );
          allowed = new Set(rows.map((r) => r.hostel_id));
        }
        responsibilities = cleanResponsibilities(patch.responsibilities, allowed);
      }
      await one(
        client,
        `select (public.manager_update_warden($1::uuid, $2::text, $3::text, $4::text, $5::text, $6::uuid[],
           $7::text, $8::boolean, $9::jsonb)).id as id`,
        [
          command.wardenId,
          patch.fullName ?? null,
          null,
          null,
          patch.employeeId ?? null,
          patch.hostelIds !== undefined ? Array.from(new Set(patch.hostelIds)) : null,
          patch.status ?? null,
          patch.trainingCompleted ?? null,
          responsibilities ? JSON.stringify(responsibilities) : null,
        ],
      );
      break;
    }

    case "admin.setWardenHostels": {
      await one(client, "select (public.manager_set_warden_hostels($1::uuid, $2::uuid[])).id as id", [
        command.wardenId,
        Array.from(new Set(command.hostelIds)),
      ]);
      break;
    }

    case "admin.resetWardenAccess": {
      const { rows } = await client.query<{ profile_id: string }>(
        "select profile_id from public.wardens where id = $1::uuid",
        [command.wardenId],
      );
      await one(client, "select public.manager_reset_warden_access($1::uuid) as ok", [command.wardenId]);
      const target = rows[0]?.profile_id;
      if (target) provision.push({ kind: "reset", profileId: target });
      break;
    }

    case "admin.createStudent": {
      const input = parseOrThrow(studentCreateSchema, command.input);
      const profileId = uuidOrNull(ids.profiles);
      const row = await one(
        client,
        `select (public.admin_create_student($1::text, $2::text, $3::uuid, $4::integer, $5::uuid,
           $6::uuid, $7::text, $8::text, $9::uuid, $10::integer)).profile_id as profile_id`,
        [
          input.fullName,
          input.rollNo,
          input.departmentId,
          input.year,
          input.hostelId,
          input.roomId ?? null,
          input.email ?? null,
          "",
          profileId,
          input.year,
        ],
      );
      const createdProfileId = String(row.profile_id ?? profileId ?? "");
      if (createdProfileId) provision.push({ kind: "create", role: "student", profileId: createdProfileId });
      break;
    }

    case "admin.updateStudent": {
      const patch = parseOrThrow(studentPatchSchema, command.patch);
      let currentHostelId: string | null = null;
      if (patch.roomId === null) {
        const { rows } = await client.query<{ hostel_id: string }>(
          "select hostel_id from public.students where id = $1::uuid",
          [command.studentId],
        );
        currentHostelId = rows[0]?.hostel_id ?? null;
      }
      await one(
        client,
        `select (public.admin_update_student($1::uuid, $2::text, $3::text, $4::text, $5::uuid, $6::integer,
           $7::uuid, $8::uuid, $9::text, $10::integer)).id as id`,
        [
          command.studentId,
          patch.fullName ?? null,
          patch.email ?? null,
          patch.phone ?? null,
          patch.departmentId ?? null,
          patch.year ?? null,
          patch.hostelId ?? null,
          patch.roomId ?? null,
          patch.status ?? null,
          patch.year ?? null,
        ],
      );
      // admin_update_student leaves the room untouched when p_room_id is null
      // unless the hostel changed; an explicit roomId:null clears it explicitly.
      if (patch.roomId === null && !(patch.hostelId && patch.hostelId !== currentHostelId)) {
        await one(client, "select (public.admin_assign_room($1::uuid, null::uuid)).id as id", [command.studentId]);
      }
      break;
    }

    case "admin.assignRoom": {
      await one(client, "select (public.admin_assign_room($1::uuid, $2::uuid)).id as id", [
        command.studentId,
        command.roomId,
      ]);
      break;
    }

    case "admin.updateSettings": {
      const patch = parseOrThrow(settingsPatchSchema, command.patch);
      await one(
        client,
        `select (public.admin_update_settings($1::integer, $2::integer, $3::boolean, $4::integer, $5::integer,
           $6::jsonb, $7::integer, $8::integer)).institution_id as id`,
        [
          patch.graceMinutes ?? null,
          patch.maxActiveRequests ?? null,
          patch.emergencyRequiresApproval ?? null,
          patch.retentionDays ?? null,
          patch.approvalSlaMinutes ?? null,
          patch.notificationRules ? JSON.stringify(patch.notificationRules) : null,
          patch.emergencyEscalationMinutes ?? null,
          patch.returnReminderLeadMinutes ?? null,
        ],
      );
      break;
    }

    case "admin.updateInstitution": {
      const patch = parseOrThrow(institutionPatchSchema, command.patch);
      await one(
        client,
        "select (public.admin_update_institution($1::text, $2::text, $3::text, $4::text, $5::text)).id as id",
        [patch.name ?? null, patch.shortName ?? null, patch.timezone ?? null, patch.academicYear ?? null, patch.address ?? null],
      );
      break;
    }

    case "admin.addHoliday": {
      const input = parseOrThrow(holidaySchema, { name: command.name, date: command.date });
      await one(client, "select (public.admin_add_holiday($1::text, $2::date)).id as id", [input.name, input.date]);
      break;
    }

    case "admin.removeHoliday": {
      await one(client, "select public.admin_remove_holiday($1::uuid) as ok", [command.holidayId]);
      break;
    }

    case "admin.announce": {
      const input = parseOrThrow(announceSchema, {
        title: command.title,
        body: command.body,
        hostelId: command.hostelId ?? null,
        pinned: command.pinned ?? false,
      });
      await one(client, "select (public.admin_announce($1::text, $2::text, $3::uuid, $4::boolean)).id as id", [
        input.title,
        input.body,
        input.hostelId ?? null,
        input.pinned ?? false,
      ]);
      break;
    }

    case "admin.createMonitor": {
      const input = parseOrThrow(createMonitorSchema, command.input);
      const profileId = uuidOrNull(ids.profiles);
      const row = await one(
        client,
        "select (public.admin_create_monitor($1::text, $2::text, $3::text, $4::uuid)).id as id",
        [input.fullName, input.email, input.phone, profileId],
      );
      const createdProfileId = String(row.id ?? profileId ?? "");
      if (createdProfileId) provision.push({ kind: "create", role: "monitor", profileId: createdProfileId });
      break;
    }

    case "admin.setMonitorStatus": {
      const input = parseOrThrow(monitorStatusSchema, {
        profileId: command.profileId,
        status: command.status,
      });
      await one(client, "select (public.admin_set_monitor_status($1::uuid, $2::text)).id as id", [
        input.profileId,
        input.status,
      ]);
      break;
    }

    case "admin.createStaff": {
      const input = parseOrThrow(staffCreateSchema, command.input);
      const staffId = uuidOrNull(ids.staff_members);
      await one(
        client,
        `select (public.manager_create_staff($1::uuid, $2::text, $3::text, $4::text, $5::text, $6::uuid)).id as id`,
        [input.hostelId, input.fullName, input.role, input.employeeId ?? null, input.phone, staffId],
      );
      break;
    }

    case "admin.generateStaff": {
      const role = parseOrThrow(staffRoleSchema, command.role);
      const staffId = uuidOrNull(ids.staff_members);
      await one(client, "select (public.manager_generate_staff($1::uuid, $2::text, $3::uuid)).id as id", [
        command.hostelId,
        role,
        staffId,
      ]);
      break;
    }

    case "admin.updateStaff": {
      const patch = parseOrThrow(staffPatchRuntimeSchema, command.patch);
      await one(
        client,
        `select (public.manager_update_staff($1::uuid, $2::text, $3::text, $4::text, $5::text, $6::text, $7::uuid)).id as id`,
        [
          command.staffId,
          patch.fullName ?? null,
          patch.role ?? null,
          patch.employeeId ?? null,
          patch.phone ?? null,
          patch.status ?? null,
          patch.hostelId ?? null,
        ],
      );
      break;
    }

    case "admin.assignStaff": {
      await one(client, "select (public.manager_assign_staff($1::uuid, $2::uuid)).id as id", [
        command.staffId,
        command.hostelId,
      ]);
      break;
    }

    case "admin.generateWardens": {
      const profileId = uuidOrNull(ids.profiles);
      const wardenId = uuidOrNull(ids.wardens);
      const row = await one(
        client,
        "select (public.manager_generate_warden($1::uuid, $2::uuid, $3::uuid)).profile_id as profile_id",
        [command.hostelId, profileId, wardenId],
      );
      const createdProfileId = String(row.profile_id ?? profileId ?? "");
      if (createdProfileId) provision.push({ kind: "create", role: "warden", profileId: createdProfileId });
      break;
    }

    case "canteen.placeOrder": {
      const input = parseOrThrow(canteenPlaceOrderSchema, command.input);
      const orderId = uuidOrNull(ids.canteen_orders);
      await one(
        client,
        "select (public.canteen_place_order($1::jsonb, $2::text, $3::uuid)).id as id",
        [JSON.stringify(input.items), input.note, orderId],
      );
      break;
    }

    case "canteen.updateOrderStatus": {
      await one(client, "select (public.canteen_update_order_status($1::uuid, $2::text)).id as id", [
        command.orderId,
        command.status,
      ]);
      break;
    }

    case "canteen.saveMenuItem": {
      const input = parseOrThrow(canteenMenuItemSchema, command.input);
      if (input.menuItemId) {
        await one(
          client,
          `select (public.canteen_update_menu_item($1::uuid, $2::text, $3::text, $4::integer, $5::boolean)).id as id`,
          [input.menuItemId, input.name, input.category, input.price, input.vegetarian],
        );
      } else {
        const menuItemId = uuidOrNull(ids.canteen_menu_items);
        await one(
          client,
          `select (public.canteen_create_menu_item($1::text, $2::text, $3::integer, $4::boolean, $5::uuid)).id as id`,
          [input.name, input.category, input.price, input.vegetarian, menuItemId],
        );
      }
      break;
    }

    case "canteen.setMenuItemAvailability": {
      await one(
        client,
        "select (public.canteen_set_menu_item_availability($1::uuid, $2::boolean)).id as id",
        [command.menuItemId, command.available],
      );
      break;
    }

    case "print.submitJob": {
      const input = parseOrThrow(printSubmitSchema, command.input);
      const jobId = uuidOrNull(ids.print_jobs);
      await one(
        client,
        `select (public.print_submit_job($1::text, $2::integer, $3::integer, $4::text, $5::text, $6::text, $7::uuid)).id as id`,
        [
          input.fileName,
          input.pages,
          input.copies,
          input.colorMode,
          input.sides,
          input.notes,
          jobId,
        ],
      );
      break;
    }

    case "print.updateJobStatus": {
      await one(client, "select (public.print_update_job_status($1::uuid, $2::text)).id as id", [
        command.jobId,
        command.status,
      ]);
      break;
    }

    case "emergency.report": {
      await one(client, "select (public.emergency_report($1::text, $2::text)).id as id", [
        command.emergencyType ?? "contact_warden",
        (command.note ?? "").trim(),
      ]);
      break;
    }

    case "emergency.acknowledge": {
      await one(client, "select (public.emergency_acknowledge($1::uuid)).id as id", [command.emergencyId]);
      break;
    }

    case "emergency.resolve": {
      await one(client, "select (public.emergency_resolve($1::uuid, $2::text)).id as id", [
        command.emergencyId,
        command.note?.trim() || null,
      ]);
      break;
    }

    default: {
      const exhaustive: never = command;
      throw new DomainError("INTERNAL", `Unknown command: ${JSON.stringify(exhaustive)}`);
    }
  }

  return { provision };
}
