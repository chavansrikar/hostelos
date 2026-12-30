import { z } from "zod";
import { DomainError } from "@/lib/domain/errors";
import { newId } from "@/lib/domain/ids";
import {
  buildActor,
  can,
  isActive,
  isAssignedWarden,
  type Actor,
  type PolicyAction,
} from "@/lib/domain/policies";
import {
  avatarUrlSchema,
  canteenMenuItemSchema,
  canteenPlaceOrderSchema,
  correctionPatchSchema,
  correctionRequestSchema,
  createMonitorSchema,
  draftInputSchema,
  emergencyReportSchema,
  hostelCreateSchema,
  hostelPatchSchema,
  locationEvidenceInputSchema,
  monitorStatusSchema,
  parseOrThrow,
  preferencesPatchSchema,
  printSubmitSchema,
  settingsPatchSchema,
  staffCreateSchema,
  staffPatchSchema,
  staffRoleSchema,
  studentCreateSchema,
  validateExitRequest,
  wardenCreateSchema,
  type DraftInput,
  type ExitRequestInput,
} from "@/lib/domain/validation";
import {
  canCancelCanteenOrder,
  canCancelPrintJob,
  nextCanteenStatus,
  nextPrintStatus,
  printTotal,
  printUnitPrice,
} from "@/lib/domain/modules";
import {
  evaluateReturnLocation,
  geofenceConfigOf,
  geofenceErrorCode,
} from "@/lib/domain/geofence";
import {
  participantFromStudent,
  resolveParticipants,
  validateGroupMemberIds,
} from "@/lib/domain/group";
import {
  ACTIVE_STATES,
  canTransition,
  type WorkflowAction,
} from "@/lib/domain/workflow";
import type {
  AppNotification,
  AuditLog,
  CanteenCategory,
  CanteenMenuItem,
  CanteenOrder,
  CorrectionPatch,
  DemoDb,
  EmergencyEvent,
  EmergencyType,
  ExitRequest,
  LocationEvidence,
  LocationEvidenceInput,
  MovementEvent,
  NotificationType,
  PrintJob,
  ReturnVerificationMethod,
  Settings,
  StaffMember,
  StaffRole,
  UserPreferences,
  WardenResponsibility,
} from "@/lib/domain/types";
import type { ErrorCode } from "@/lib/domain/errors";
import { defaultPreferences } from "./seed";

/** Discriminated union of every mutation the demo backend understands. */
export type Command =
  | { type: "request.saveDraft"; input: DraftInput }
  | { type: "request.submit"; input: ExitRequestInput }
  | { type: "request.resubmit"; requestId: string; expectedVersion: number; input: ExitRequestInput }
  | { type: "request.cancel"; requestId: string; expectedVersion: number; reason?: string }
  | { type: "request.approve"; requestId: string; expectedVersion: number; note?: string }
  | { type: "request.reject"; requestId: string; expectedVersion: number; note: string }
  | { type: "request.clarify"; requestId: string; expectedVersion: number; note: string }
  | { type: "movement.verifyExit"; requestId: string; expectedVersion: number }
  | {
      type: "movement.confirmReturn";
      requestId: string;
      expectedVersion: number;
      location?: LocationEvidenceInput;
    }
  | {
      type: "movement.verifyReturn";
      requestId: string;
      expectedVersion: number;
      method?: ReturnVerificationMethod;
      reason?: string;
      note?: string;
    }
  | { type: "system.sweepOverdue" }
  | { type: "correction.request"; requestId: string; reason: string; proposedChanges: CorrectionPatch }
  | { type: "correction.review"; correctionId: string; approve: boolean; note?: string }
  | { type: "admin.createHostel"; input: z.input<typeof hostelCreateSchema> }
  | { type: "admin.updateHostel"; hostelId: string; patch: z.input<typeof hostelPatchSchema> }
  | { type: "admin.archiveHostel"; hostelId: string; archived: boolean }
  | { type: "admin.createWarden"; input: z.input<typeof wardenCreateSchema> }
  | {
      type: "admin.updateWarden";
      wardenId: string;
      patch: {
        fullName?: string;
        employeeId?: string;
        hostelIds?: string[];
        status?: "active" | "inactive";
        trainingCompleted?: boolean;
        responsibilities?: WardenResponsibility[];
      };
    }
  | { type: "admin.setWardenHostels"; wardenId: string; hostelIds: string[] }
  | { type: "admin.resetWardenAccess"; wardenId: string }
  | { type: "admin.createStudent"; input: z.input<typeof studentCreateSchema> }
  | {
      type: "admin.updateStudent";
      studentId: string;
      patch: {
        fullName?: string;
        email?: string;
        phone?: string;
        departmentId?: string;
        year?: number;
        hostelId?: string;
        roomId?: string | null;
        status?: "active" | "inactive";
      };
    }
  | { type: "admin.assignRoom"; studentId: string; roomId: string | null }
  | { type: "admin.updateSettings"; patch: Partial<Settings> }
  | {
      type: "admin.updateInstitution";
      patch: { name?: string; shortName?: string; timezone?: string; academicYear?: string; address?: string };
    }
  | { type: "admin.addHoliday"; name: string; date: string }
  | { type: "admin.removeHoliday"; holidayId: string }
  | { type: "admin.announce"; title: string; body: string; hostelId?: string | null; pinned?: boolean }
  | { type: "admin.createMonitor"; input: z.input<typeof createMonitorSchema> }
  | { type: "admin.setMonitorStatus"; profileId: string; status: "active" | "inactive" }
  | { type: "admin.createStaff"; input: z.input<typeof staffCreateSchema> }
  | { type: "admin.generateStaff"; hostelId: string; role: StaffRole }
  | { type: "admin.updateStaff"; staffId: string; patch: z.input<typeof staffPatchSchema> }
  | { type: "admin.assignStaff"; staffId: string; hostelId: string }
  | { type: "admin.generateWardens"; hostelId: string }
  | { type: "canteen.placeOrder"; input: z.input<typeof canteenPlaceOrderSchema> }
  | {
      type: "canteen.updateOrderStatus";
      orderId: string;
      status: "preparing" | "ready" | "completed" | "cancelled";
    }
  | { type: "canteen.saveMenuItem"; input: z.input<typeof canteenMenuItemSchema> }
  | { type: "canteen.setMenuItemAvailability"; menuItemId: string; available: boolean }
  | { type: "print.submitJob"; input: z.input<typeof printSubmitSchema> }
  | {
      type: "print.updateJobStatus";
      jobId: string;
      status: "printing" | "ready" | "collected" | "cancelled";
    }
  | { type: "notification.markRead"; notificationId: string }
  | { type: "notification.markAllRead" }
  | { type: "preferences.update"; patch: Partial<UserPreferences> }
  | { type: "profile.updateAvatar"; dataUrl: string | null }
  | { type: "emergency.report"; emergencyType?: EmergencyType; note?: string }
  | { type: "emergency.acknowledge"; emergencyId: string; note?: string }
  | { type: "emergency.resolve"; emergencyId: string; note?: string }
  | { type: "auth.recordSignIn" };

export type CommandType = Command["type"];

const ACTIVE: readonly string[] = ACTIVE_STATES;

const settingsPatchFull = settingsPatchSchema.extend({
  notificationRules: z
    .object({
      overdueAlerts: z.boolean().optional(),
      pendingAlerts: z.boolean().optional(),
      emergencyAlerts: z.boolean().optional(),
      dailyDigest: z.boolean().optional(),
    })
    .optional(),
});

const wardenPatchSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  employeeId: z.string().trim().min(1).max(40).optional(),
  hostelIds: z.array(z.string()).optional(),
  status: z.enum(["active", "inactive"]).optional(),
  trainingCompleted: z.boolean().optional(),
  responsibilities: z
    .array(
      z.object({
        hostelId: z.string().min(1),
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
  departmentId: z.string().min(1).optional(),
  year: z.coerce.number().int().min(1).max(6).optional(),
  hostelId: z.string().min(1).optional(),
  roomId: z.string().nullable().optional(),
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

const holidaySchema = z.object({
  name: z.string().trim().min(2).max(120),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
});

const announceSchema = z.object({
  title: z.string().trim().min(3).max(120),
  body: z.string().trim().min(5).max(2000),
  hostelId: z.string().nullable().optional(),
  pinned: z.boolean().optional(),
});

// ───────────────────────────── helpers ─────────────────────────────

function requireActor(db: DemoDb, profileId: string | null): Actor {
  if (!profileId) throw new DomainError("NOT_AUTHENTICATED", "Please sign in to continue.");
  const actor = buildActor(db, profileId);
  if (!actor) throw new DomainError("NOT_AUTHENTICATED", "Please sign in to continue.");
  if (!isActive(actor)) throw new DomainError("FORBIDDEN", "Your account is not active.");
  return actor;
}

function requireOwner(db: DemoDb, profileId: string | null): Actor {
  const actor = requireActor(db, profileId);
  if (actor.role !== "super_admin") {
    throw new DomainError("FORBIDDEN", "Only the institution owner can perform this action.");
  }
  return actor;
}

/** Owner or assistant monitor (semi-admin) for hostel/warden/staff/module operations. */
function requireManager(db: DemoDb, profileId: string | null, action: PolicyAction): Actor {
  const actor = requireActor(db, profileId);
  if (!can(actor, action)) {
    throw new DomainError("FORBIDDEN", "Only the institution owner or an assistant monitor can perform this action.");
  }
  return actor;
}

const GENERATED_STAFF_NAMES = [
  "Ravi Kumar",
  "Priya Nair",
  "Suresh Babu",
  "Anitha Reddy",
  "Manoj Verma",
  "Lakshmi Prasanna",
  "Kiran Kumar",
  "Deepa Menon",
  "Rahul Shetty",
  "Swathi Rao",
  "Naveen Reddy",
  "Pooja Sharma",
  "Vijay Bhaskar",
  "Sneha Patel",
  "Arun Joshi",
  "Bhavani Devi",
  "Ganesh Naik",
  "Divya Sree",
  "Prasad Murthy",
  "Rekha Singh",
];

const GENERATED_WARDEN_NAMES = [
  "Meera Krishnan",
  "Rajeshwari Rao",
  "Harish Chandra",
  "Sridevi Nair",
  "Anil Kumar",
  "Vasundhara Devi",
  "Nagesh Rao",
  "Kalyani Prasad",
  "Bhaskar Reddy",
  "Padmaja Sharma",
  "Srinath Iyer",
  "Lavanya Menon",
  "Mahesh Babu",
  "Jyothi Lakshmi",
  "Raghavendra Rao",
];

function uniqueGeneratedName(pool: string[], existing: Set<string>, seed: number): string {
  for (let i = 0; i < pool.length; i += 1) {
    const candidate = pool[(seed + i) % pool.length];
    if (!existing.has(candidate)) return candidate;
  }
  const base = pool[seed % pool.length];
  let n = 2;
  while (existing.has(`${base} ${n}`)) n += 1;
  return `${base} ${n}`;
}

function nextStaffEmployeeId(db: DemoDb): string {
  let n = 1000 + db.staff.length + 1;
  while (db.staff.some((s) => s.employeeId === `S-${n}`)) n += 1;
  return `S-${n}`;
}

function nextWardenEmployeeId(db: DemoDb): string {
  let n = 1000 + db.wardens.length + 1;
  while (db.wardens.some((w) => w.employeeId === `W-${n}`)) n += 1;
  return `W-${n}`;
}

function nextOrderCode(prefix: "CQ" | "PR", existingCodes: string[]): string {
  let max = 1000;
  for (const code of existingCodes) {
    const match = /^(?:CQ|PR)-(\d+)$/.exec(code);
    if (!match) continue;
    const n = Number(match[1]);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return `${prefix}-${String(max + 1).padStart(4, "0")}`;
}

function actorHostelId(db: DemoDb, actor: Actor): string | null {
  if (actor.role !== "student" || !actor.studentId) return null;
  return db.students.find((s) => s.id === actor.studentId)?.hostelId ?? null;
}

function getRequest(db: DemoDb, requestId: string): ExitRequest {
  const req = db.requests.find((r) => r.id === requestId);
  if (!req) throw new DomainError("NOT_FOUND", "Request not found.");
  return req;
}

function requireVersion(req: ExitRequest, expectedVersion: number): void {
  if (req.version !== expectedVersion) {
    throw new DomainError("VERSION_CONFLICT", "This request was just updated. Refresh and try again.");
  }
}

function requireTransition(req: ExitRequest, action: WorkflowAction): void {
  if (!canTransition(req.state, action)) {
    throw new DomainError(
      "INVALID_TRANSITION",
      `This action is not allowed while the request is ${req.state}.`,
    );
  }
}

function requireStudentOwner(actor: Actor, req: ExitRequest): void {
  if (actor.role !== "student" || !actor.studentId || actor.studentId !== req.studentId) {
    throw new DomainError("FORBIDDEN", "You can only act on your own requests.");
  }
}

function requireAssignedWarden(actor: Actor, hostelId: string): void {
  if (actor.role !== "warden" || !isAssignedWarden(actor, hostelId)) {
    throw new DomainError("FORBIDDEN", "You are not assigned to this hostel.");
  }
}

function studentOf(db: DemoDb, studentId: string) {
  const student = db.students.find((s) => s.id === studentId);
  if (!student) throw new DomainError("NOT_FOUND", "Student not found.");
  return student;
}

function profileName(db: DemoDb, profileId: string): string {
  return db.profiles.find((p) => p.id === profileId)?.fullName ?? "User";
}

function studentName(db: DemoDb, studentId: string): string {
  const s = db.students.find((x) => x.id === studentId);
  return s ? profileName(db, s.profileId) : "Student";
}

function writeAudit(
  db: DemoDb,
  actor: { profileId: string; role: string; fullName: string } | null,
  action: string,
  entityType: string,
  entityId: string,
  summary: string,
  at: string,
  metadata: Record<string, unknown> = {},
): AuditLog {
  db.auditSeq += 1;
  const entry: AuditLog = {
    id: `aud-${String(db.auditSeq).padStart(5, "0")}`,
    actorProfileId: actor?.profileId ?? null,
    actorRole: actor?.role ?? "system",
    actorName: actor?.fullName ?? "System",
    action,
    entityType,
    entityId,
    summary,
    metadata,
    createdAt: at,
  };
  db.auditLogs.push(entry);
  return entry;
}

function writeEvent(
  db: DemoDb,
  req: ExitRequest,
  type: MovementEvent["type"],
  actor: Actor | null,
  at: string,
  note: string | null = null,
  metadata: Record<string, unknown> = {},
): MovementEvent {
  const event: MovementEvent = {
    id: `evt-${String(db.events.length + 1).padStart(5, "0")}-${newId("e").slice(-4)}`,
    requestId: req.id,
    studentId: req.studentId,
    hostelId: req.hostelId,
    type,
    actorProfileId: actor?.profileId ?? null,
    actorRole: actor ? (actor.role as "warden" | "student" | "super_admin") : "system",
    actorName: actor?.fullName ?? "System",
    occurredAt: at,
    note,
    metadata,
  };
  db.events.push(event);
  return event;
}

function writeNotification(
  db: DemoDb,
  recipientProfileId: string,
  type: NotificationType,
  title: string,
  body: string,
  at: string,
  opts: { link?: string | null; hostelId?: string | null; requestId?: string | null } = {},
): AppNotification {
  const n: AppNotification = {
    id: newId("ntf"),
    recipientProfileId,
    type,
    title,
    body,
    link: opts.link ?? null,
    hostelId: opts.hostelId ?? null,
    requestId: opts.requestId ?? null,
    readAt: null,
    createdAt: at,
  };
  db.notifications.push(n);
  return n;
}

function activeWardenProfileIds(db: DemoDb, hostelId: string): string[] {
  const wardenIds = db.wardens
    .filter((w) => w.status === "active" && w.hostelIds.includes(hostelId))
    .map((w) => w.profileId);
  return wardenIds.filter((pid) => db.profiles.find((p) => p.id === pid)?.status === "active");
}

function ownerProfileIds(db: DemoDb): string[] {
  return db.profiles.filter((p) => p.role === "super_admin" && p.status === "active").map((p) => p.id);
}

function notifyWardens(
  db: DemoDb,
  hostelId: string,
  type: NotificationType,
  title: string,
  body: string,
  at: string,
  opts: { link?: string | null; requestId?: string | null } = {},
): void {
  for (const pid of activeWardenProfileIds(db, hostelId)) {
    writeNotification(db, pid, type, title, body, at, { ...opts, hostelId });
  }
}

function bump(req: ExitRequest, at: string): void {
  req.version += 1;
  req.updatedAt = at;
}

function activeRequestFor(db: DemoDb, studentId: string): ExitRequest | undefined {
  return db.requests.find(
    (r) =>
      ACTIVE.includes(r.state) &&
      (r.studentId === studentId || (r.participants ?? []).some((p) => p.studentId === studentId)),
  );
}

/**
 * Mirrors `private.mirror_request_notification` in SQL: copies a notification
 * addressed to the lead student profile onto the active companions of the
 * request (never to the lead again, never to inactive profiles).
 */
function mirrorToCompanions(
  db: DemoDb,
  req: ExitRequest,
  leadProfileId: string,
  type: NotificationType,
  title: string,
  body: string,
  at: string,
  opts: { link?: string | null; hostelId?: string | null; requestId?: string | null } = {},
): void {
  const seen = new Set<string>([leadProfileId]);
  for (const participant of resolveParticipants(db, req)) {
    if (participant.isLead) continue;
    const student = db.students.find((s) => s.id === participant.studentId);
    if (!student) continue;
    const profile = db.profiles.find((p) => p.id === student.profileId);
    if (!profile || profile.status !== "active") continue;
    if (seen.has(profile.id)) continue;
    seen.add(profile.id);
    writeNotification(db, profile.id, type, title, body, at, opts);
  }
}

/** Notifies the lead student profile and mirrors the notification to companions. */
function notifyRequestStudent(
  db: DemoDb,
  req: ExitRequest,
  type: NotificationType,
  title: string,
  body: string,
  at: string,
  opts: { link?: string | null; hostelId?: string | null; requestId?: string | null } = {},
): void {
  const lead = db.students.find((s) => s.id === req.studentId);
  if (!lead) return;
  writeNotification(db, lead.profileId, type, title, body, at, opts);
  mirrorToCompanions(db, req, lead.profileId, type, title, body, at, opts);
}

/** Mirrors `private.notify_request_members`: custom notifications to companions only. */
function notifyCompanions(
  db: DemoDb,
  req: ExitRequest,
  type: NotificationType,
  title: string,
  body: string,
  at: string,
): void {
  const leadProfileId = db.students.find((s) => s.id === req.studentId)?.profileId ?? "";
  const seen = new Set<string>([leadProfileId]);
  for (const participant of resolveParticipants(db, req)) {
    if (participant.isLead) continue;
    const student = db.students.find((s) => s.id === participant.studentId);
    if (!student) continue;
    const profile = db.profiles.find((p) => p.id === student.profileId);
    if (!profile || profile.status !== "active") continue;
    if (seen.has(profile.id)) continue;
    seen.add(profile.id);
    writeNotification(db, profile.id, type, title, body, at, {
      link: `/student/requests/${req.id}`,
      hostelId: req.hostelId,
      requestId: req.id,
    });
  }
}

/**
 * Mirrors `private.sync_group_members`: ensures lead membership, validates
 * companions, preserves existing companions when `preserveWhenNull` and
 * `memberIds === undefined`, otherwise replaces the companion set.
 */
function syncGroupMembers(
  db: DemoDb,
  req: ExitRequest,
  leadStudentId: string,
  memberIds: string[] | null | undefined,
  preserveWhenNull: boolean,
): string[] {
  const lead =
    participantFromStudent(db, leadStudentId, true) ?? {
      studentId: leadStudentId,
      fullName: studentName(db, leadStudentId),
      rollNo: "—",
      roomNumber: "",
      isLead: true,
    };
  const existing = (req.participants ?? []).filter((p) => p.studentId !== leadStudentId);
  if (preserveWhenNull && memberIds === undefined) {
    req.participants = [lead, ...existing.map((p) => ({ ...p, isLead: false }))];
    return existing.map((p) => p.studentId);
  }
  const ids = validateGroupMemberIds(db, leadStudentId, req.id, memberIds ?? []);
  const companions = ids
    .map((id) => participantFromStudent(db, id, false))
    .filter((p): p is NonNullable<typeof p> => p !== null);
  req.participants = [lead, ...companions];
  return ids;
}

function applyRequestFields(req: ExitRequest, data: ExitRequestInput): void {
  req.destination = data.destination;
  req.reasonCategory = data.reasonCategory as ExitRequest["reasonCategory"];
  req.academicSubcategory = (data.academicSubcategory ?? null) as ExitRequest["academicSubcategory"];
  req.reasonText = data.reasonText;
  req.expectedReturnAt = data.expectedReturnAt;
  req.notes = data.notes ?? "";
  req.hasPhotoEvidence = data.hasPhotoEvidence ?? false;
  req.isEmergency = data.isEmergency ?? false;
}

function requireNote(note: string | undefined, label = "note"): string {
  const trimmed = (note ?? "").trim();
  if (trimmed.length < 3) {
    throw new DomainError("VALIDATION", `Please provide a short ${label} (at least 3 characters).`, label);
  }
  return trimmed;
}

// ───────────────────────────── reducer ─────────────────────────────

/**
 * Pure command reducer. Returns a new DemoDb (never mutates the input) or
 * throws DomainError. Mirrors the Supabase RPC contract in API_DOCUMENTATION.md.
 */
export function applyCommand(
  dbInput: DemoDb,
  profileId: string | null,
  command: Command,
  now: Date = new Date(),
): DemoDb {
  const db = structuredClone(dbInput);
  const at = now.toISOString();

  switch (command.type) {
    case "auth.recordSignIn": {
      const actor = requireActor(db, profileId);
      writeAudit(db, actor, "auth.sign_in", "profile", actor.profileId, `${actor.fullName} signed in`, at);
      return db;
    }

    case "preferences.update": {
      const actor = requireActor(db, profileId);
      const patch = parseOrThrow(preferencesPatchSchema, command.patch) as Partial<UserPreferences>;
      const current = db.preferences[actor.profileId] ?? defaultPreferences();
      const next: UserPreferences = { ...current, ...patch };
      if (patch.tutorialsSeen) next.tutorialsSeen = Array.from(new Set(patch.tutorialsSeen));
      db.preferences[actor.profileId] = next;
      return db;
    }

    case "profile.updateAvatar": {
      const actor = requireActor(db, profileId);
      const dataUrl = parseOrThrow(avatarUrlSchema, command.dataUrl);
      const profile = db.profiles.find((p) => p.id === actor.profileId);
      if (!profile) throw new DomainError("NOT_FOUND", "Profile not found.");
      profile.avatarUrl = dataUrl;
      writeAudit(
        db,
        actor,
        "profile.update_avatar",
        "profile",
        actor.profileId,
        dataUrl ? `${actor.fullName} updated their profile photo` : `${actor.fullName} removed their profile photo`,
        at,
        { hasAvatar: dataUrl !== null },
      );
      return db;
    }

    case "notification.markRead": {
      const actor = requireActor(db, profileId);
      const n = db.notifications.find((x) => x.id === command.notificationId);
      if (!n || n.recipientProfileId !== actor.profileId) {
        throw new DomainError("NOT_FOUND", "Notification not found.");
      }
      if (!n.readAt) n.readAt = at;
      return db;
    }

    case "notification.markAllRead": {
      const actor = requireActor(db, profileId);
      for (const n of db.notifications) {
        if (n.recipientProfileId === actor.profileId && !n.readAt) n.readAt = at;
      }
      return db;
    }

    case "request.saveDraft": {
      const actor = requireActor(db, profileId);
      if (actor.role !== "student" || !actor.studentId) {
        throw new DomainError("FORBIDDEN", "Only students can save exit requests.");
      }
      const input = parseOrThrow(draftInputSchema, command.input) as DraftInput;
      const existingDraft = db.requests.find(
        (r) => r.studentId === actor.studentId && r.state === "DRAFT",
      );
      if (!existingDraft) {
        const otherActive = activeRequestFor(db, actor.studentId);
        if (otherActive) {
          throw new DomainError("DUPLICATE_ACTIVE_REQUEST", "You already have an active exit request.");
        }
      } else if (input.expectedReturnAt && Number.isNaN(new Date(input.expectedReturnAt).getTime())) {
        throw new DomainError("VALIDATION", "Enter a valid date and time.", "expectedReturnAt");
      }
      const fallbackReturn = new Date(now.getTime() + 2 * 3600 * 1000).toISOString();
      const student = studentOf(db, actor.studentId);
      if (existingDraft) {
        const memberIds = syncGroupMembers(db, existingDraft, actor.studentId, input.memberIds, true);
        if (input.destination !== undefined) existingDraft.destination = input.destination;
        if (input.reasonCategory !== undefined) {
          existingDraft.reasonCategory = input.reasonCategory as ExitRequest["reasonCategory"];
        }
        if (input.academicSubcategory !== undefined) {
          existingDraft.academicSubcategory = (input.academicSubcategory ?? null) as ExitRequest["academicSubcategory"];
        }
        if (input.reasonText !== undefined) existingDraft.reasonText = input.reasonText;
        if (input.expectedReturnAt !== undefined) existingDraft.expectedReturnAt = input.expectedReturnAt;
        if (input.notes !== undefined) existingDraft.notes = input.notes;
        if (input.hasPhotoEvidence !== undefined) existingDraft.hasPhotoEvidence = input.hasPhotoEvidence;
        if (input.isEmergency !== undefined) existingDraft.isEmergency = input.isEmergency;
        bump(existingDraft, at);
        writeAudit(db, actor, "request.save_draft", "exit_request", existingDraft.id, `${actor.fullName} updated a draft exit request`, at, {
          hostelId: existingDraft.hostelId,
          memberIds,
          groupSize: 1 + memberIds.length,
        });
        return db;
      }
      const req: ExitRequest = {
        id: newId("req"),
        studentId: actor.studentId,
        hostelId: student.hostelId,
        destination: input.destination ?? "",
        reasonCategory: (input.reasonCategory as ExitRequest["reasonCategory"]) ?? "other",
        academicSubcategory: (input.academicSubcategory ?? null) as ExitRequest["academicSubcategory"],
        reasonText: input.reasonText ?? "",
        expectedReturnAt: input.expectedReturnAt ?? fallbackReturn,
        notes: input.notes ?? "",
        hasPhotoEvidence: input.hasPhotoEvidence ?? false,
        isEmergency: input.isEmergency ?? false,
        state: "DRAFT",
        version: 1,
        createdAt: at,
        updatedAt: at,
        submittedAt: null,
        decidedAt: null,
        decidedBy: null,
        decisionNote: null,
        exitedAt: null,
        exitedVerifiedBy: null,
        returnConfirmedAt: null,
        returnedAt: null,
        returnVerifiedBy: null,
        overdueFlaggedAt: null,
        cancelledAt: null,
        cancelReason: null,
        clarificationNote: null,
        clarificationRequestedAt: null,
        correctedFields: {},
      };
      const memberIds = syncGroupMembers(db, req, actor.studentId, input.memberIds, false);
      db.requests.push(req);
      writeAudit(db, actor, "request.save_draft", "exit_request", req.id, `${actor.fullName} saved a draft exit request`, at, {
        hostelId: req.hostelId,
        memberIds,
        groupSize: 1 + memberIds.length,
      });
      return db;
    }

    case "request.submit": {
      const actor = requireActor(db, profileId);
      if (actor.role !== "student" || !actor.studentId) {
        throw new DomainError("FORBIDDEN", "Only students can submit exit requests.");
      }
      const data = validateExitRequest(command.input, now) as ExitRequestInput;
      const existingDraft = db.requests.find(
        (r) => r.studentId === actor.studentId && r.state === "DRAFT",
      );
      if (!existingDraft && activeRequestFor(db, actor.studentId)) {
        throw new DomainError("DUPLICATE_ACTIVE_REQUEST", "You already have an active exit request.");
      }
      const student = studentOf(db, actor.studentId);
      let req: ExitRequest;
      let memberIds: string[];
      if (existingDraft) {
        req = existingDraft;
        memberIds = syncGroupMembers(db, req, actor.studentId, data.memberIds, false);
        applyRequestFields(req, data);
        req.state = "PENDING";
        req.submittedAt = at;
        req.updatedAt = at;
        req.version += 1;
      } else {
        req = {
          id: newId("req"),
          studentId: actor.studentId,
          hostelId: student.hostelId,
          destination: data.destination,
          reasonCategory: data.reasonCategory as ExitRequest["reasonCategory"],
          academicSubcategory: (data.academicSubcategory ?? null) as ExitRequest["academicSubcategory"],
          reasonText: data.reasonText,
          expectedReturnAt: data.expectedReturnAt,
          notes: data.notes ?? "",
          hasPhotoEvidence: data.hasPhotoEvidence ?? false,
          isEmergency: data.isEmergency ?? false,
          returnEvidence: null,
          state: "PENDING",
          version: 1,
          createdAt: at,
          updatedAt: at,
          submittedAt: at,
          decidedAt: null,
          decidedBy: null,
          decisionNote: null,
          exitedAt: null,
          exitedVerifiedBy: null,
          returnConfirmedAt: null,
          returnedAt: null,
          returnVerifiedBy: null,
          overdueFlaggedAt: null,
          cancelledAt: null,
          cancelReason: null,
          clarificationNote: null,
          clarificationRequestedAt: null,
          correctedFields: {},
        };
        memberIds = syncGroupMembers(db, req, actor.studentId, data.memberIds, false);
        db.requests.push(req);
      }
      const groupSize = 1 + memberIds.length;
      writeAudit(db, actor, "request.submit", "exit_request", req.id, `${actor.fullName} submitted an exit request to ${req.destination}`, at, {
        category: req.reasonCategory,
        hostelId: req.hostelId,
        emergency: req.isEmergency,
        academicSubcategory: req.academicSubcategory ?? null,
        memberIds,
        groupSize,
      });
      notifyWardens(
        db,
        req.hostelId,
        "request_submitted",
        groupSize > 1
          ? `New group exit request: ${actor.fullName} +${groupSize - 1}`
          : `New exit request: ${actor.fullName}`,
        groupSize > 1
          ? `${req.reasonCategory} · ${req.destination} · group of ${groupSize}`
          : `${req.reasonCategory} · ${req.destination}`,
        at,
        { link: "/warden/going-out", requestId: req.id },
      );
      if (req.isEmergency) {
        notifyWardens(
          db,
          req.hostelId,
          "emergency",
          `Emergency exit request: ${actor.fullName}`,
          groupSize > 1 ? `${req.reasonText} · group of ${groupSize}` : req.reasonText,
          at,
          { link: "/warden/going-out", requestId: req.id },
        );
      }
      if (groupSize > 1) {
        notifyCompanions(
          db,
          req,
          "request_submitted",
          "Added to group exit request",
          `${actor.fullName} added you to a group exit request to ${req.destination} (group of ${groupSize}).`,
          at,
        );
      }
      return db;
    }

    case "request.resubmit": {
      const actor = requireActor(db, profileId);
      const req = getRequest(db, command.requestId);
      requireStudentOwner(actor, req);
      requireVersion(req, command.expectedVersion);
      requireTransition(req, "resubmit");
      const data = validateExitRequest(command.input, now) as ExitRequestInput;
      const memberIds = syncGroupMembers(db, req, req.studentId, data.memberIds, true);
      const groupSize = 1 + memberIds.length;
      applyRequestFields(req, data);
      req.state = "PENDING";
      req.submittedAt = at;
      bump(req, at);
      writeAudit(db, actor, "request.resubmit", "exit_request", req.id, `${actor.fullName} answered the warden and resubmitted the request`, at, {
        hostelId: req.hostelId,
        memberIds,
        groupSize,
      });
      notifyWardens(
        db,
        req.hostelId,
        "request_resubmitted",
        groupSize > 1
          ? `${actor.fullName} resubmitted a group request (+${groupSize - 1})`
          : `${actor.fullName} resubmitted a request`,
        groupSize > 1
          ? `${req.reasonCategory} · ${req.destination} · group of ${groupSize}`
          : `${req.reasonCategory} · ${req.destination}`,
        at,
        { link: "/warden/going-out", requestId: req.id },
      );
      if (groupSize > 1) {
        notifyCompanions(
          db,
          req,
          "request_resubmitted",
          "Group exit request updated",
          `${actor.fullName} updated the group exit request to ${req.destination} (group of ${groupSize}).`,
          at,
        );
      }
      return db;
    }

    case "request.cancel": {
      const actor = requireActor(db, profileId);
      const req = getRequest(db, command.requestId);
      requireStudentOwner(actor, req);
      requireVersion(req, command.expectedVersion);
      requireTransition(req, "cancel");
      req.state = "CANCELLED";
      req.cancelledAt = at;
      req.cancelReason = (command.reason ?? "").trim() || null;
      bump(req, at);
      writeAudit(db, actor, "request.cancel", "exit_request", req.id, `${actor.fullName} cancelled an exit request`, at, { hostelId: req.hostelId });
      notifyWardens(
        db,
        req.hostelId,
        "request_cancelled",
        `${actor.fullName} cancelled a request`,
        `${req.destination} · ${req.cancelReason ?? "Cancelled by student"}`,
        at,
        { link: "/warden/going-out", requestId: req.id },
      );
      return db;
    }

    case "request.approve":
    case "request.reject":
    case "request.clarify": {
      const actor = requireActor(db, profileId);
      const req = getRequest(db, command.requestId);
      requireAssignedWarden(actor, req.hostelId);
      requireVersion(req, command.expectedVersion);
      const action = command.type === "request.approve" ? "approve" : command.type === "request.reject" ? "reject" : "clarify";
      requireTransition(req, action);
      if (action === "approve") {
        req.state = "APPROVED";
        req.decidedAt = at;
        req.decidedBy = actor.profileId;
        req.decisionNote = (command as { note?: string }).note?.trim() || null;
        bump(req, at);
        writeAudit(db, actor, "request.approve", "exit_request", req.id, `${actor.fullName} approved ${studentName(db, req.studentId)}'s request`, at, { hostelId: req.hostelId });
        notifyRequestStudent(
          db,
          req,
          "request_approved",
          "Exit request approved",
          `${req.destination} · ${req.decisionNote ?? "Approved. Please confirm at the gate when you leave."}`,
          at,
          { link: `/student/requests/${req.id}`, hostelId: req.hostelId, requestId: req.id },
        );
      } else if (action === "reject") {
        const note = requireNote((command as { note: string }).note, "reason");
        req.state = "REJECTED";
        req.decidedAt = at;
        req.decidedBy = actor.profileId;
        req.decisionNote = note;
        bump(req, at);
        writeAudit(db, actor, "request.reject", "exit_request", req.id, `${actor.fullName} rejected ${studentName(db, req.studentId)}'s request`, at, { hostelId: req.hostelId });
        notifyRequestStudent(
          db,
          req,
          "request_rejected",
          "Exit request rejected",
          `${req.destination} · ${note}`,
          at,
          { link: `/student/requests/${req.id}`, hostelId: req.hostelId, requestId: req.id },
        );
      } else {
        const note = requireNote((command as { note: string }).note, "question");
        req.state = "NEEDS_CLARIFICATION";
        req.decidedAt = at;
        req.decidedBy = actor.profileId;
        req.clarificationNote = note;
        req.clarificationRequestedAt = at;
        bump(req, at);
        writeAudit(db, actor, "request.clarify", "exit_request", req.id, `${actor.fullName} asked ${studentName(db, req.studentId)} for more details`, at, { hostelId: req.hostelId });
        notifyRequestStudent(
          db,
          req,
          "request_clarification",
          "Warden asked a question",
          note,
          at,
          { link: `/student/requests/${req.id}`, hostelId: req.hostelId, requestId: req.id },
        );
      }
      return db;
    }

    case "movement.verifyExit": {
      const actor = requireActor(db, profileId);
      const req = getRequest(db, command.requestId);
      requireAssignedWarden(actor, req.hostelId);
      requireVersion(req, command.expectedVersion);
      requireTransition(req, "verify_exit");
      req.state = "EXIT_VERIFIED";
      req.exitedAt = at;
      req.exitedVerifiedBy = actor.profileId;
      bump(req, at);
      writeEvent(db, req, "EXIT_VERIFIED", actor, at, null, { source: "warden-gate" });
      writeAudit(db, actor, "movement.verify_exit", "exit_request", req.id, `${actor.fullName} confirmed ${studentName(db, req.studentId)} went outside`, at, { hostelId: req.hostelId });
      notifyRequestStudent(
        db,
        req,
        "exit_verified",
        "You have left the hostel",
        `Expected back by ${req.expectedReturnAt}. Confirm your return when you are back.`,
        at,
        { link: `/student/requests/${req.id}`, hostelId: req.hostelId, requestId: req.id },
      );
      for (const ownerId of ownerProfileIds(db)) {
        writeNotification(
          db,
          ownerId,
          "exit_verified",
          `Departure verified: ${studentName(db, req.studentId)}`,
          `${req.destination} · ${actor.fullName} verified at the gate`,
          at,
          { link: "/owner/movement", hostelId: req.hostelId, requestId: req.id },
        );
      }
      return db;
    }

    case "movement.confirmReturn": {
      const actor = requireActor(db, profileId);
      const req = getRequest(db, command.requestId);
      requireStudentOwner(actor, req);
      requireVersion(req, command.expectedVersion);
      requireTransition(req, "confirm_return");
      const hostel = db.hostels.find((h) => h.id === req.hostelId) ?? null;
      const config = geofenceConfigOf(hostel);
      let locationEvidence: LocationEvidence | null = null;
      if (config) {
        // Geofence is configured: independently validate a fresh location fix.
        if (!command.location) {
          throw new DomainError(
            "GEOFENCE_REQUIRED",
            "Turn on location and capture your current position to confirm your return.",
            "location",
          );
        }
        const parsed = locationEvidenceInputSchema.safeParse(command.location);
        if (!parsed.success) {
          throw new DomainError("INVALID_LOCATION", "The location reading is not valid. Refresh and try again.", "location");
        }
        const evaluation = evaluateReturnLocation(hostel, parsed.data, now);
        const code = geofenceErrorCode(evaluation.reason);
        if (code) {
          throw new DomainError(code as ErrorCode, evaluation.message, "location");
        }
        locationEvidence = {
          latitude: parsed.data.latitude,
          longitude: parsed.data.longitude,
          accuracyM: Math.round(parsed.data.accuracyM),
          capturedAt: parsed.data.capturedAt,
          distanceM: evaluation.distanceM,
          radiusM: evaluation.radiusM,
          eligible: true,
          reason: "eligible",
          submittedAt: at,
          attempt: 1,
        };
      }
      const wasLate = req.state === "OVERDUE" || req.overdueFlaggedAt !== null;
      req.state = "RETURN_PENDING";
      req.returnConfirmedAt = at;
      req.returnEvidence = {
        location: locationEvidence,
        method: config ? "geofence" : "legacy",
      };
      bump(req, at);
      writeEvent(db, req, "RETURN_CONFIRMED", actor, at, null, {
        lateReturn: wasLate,
        source: "student-app",
        geofence: config
          ? {
              configured: true,
              eligible: true,
              distanceM: locationEvidence?.distanceM ?? null,
              radiusM: locationEvidence?.radiusM ?? null,
              accuracyM: locationEvidence?.accuracyM ?? null,
              capturedAt: locationEvidence?.capturedAt ?? null,
              reason: "eligible",
            }
          : { configured: false, reason: "not_configured" },
      });
      writeAudit(db, actor, "request.confirm_return", "exit_request", req.id, `${actor.fullName} confirmed they have returned`, at, {
        hostelId: req.hostelId,
        lateReturn: wasLate,
        geofence: locationEvidence
          ? { eligible: true, distanceM: locationEvidence.distanceM, accuracyM: locationEvidence.accuracyM }
          : { configured: false },
      });
      notifyWardens(
        db,
        req.hostelId,
        "return_confirmed",
        `${actor.fullName} says they have returned`,
        locationEvidence
          ? `Location check passed (about ${locationEvidence.distanceM} m from the hostel). Please confirm the physical return at the gate.`
          : "Please confirm the return at the gate.",
        at,
        { link: "/warden/coming-back", requestId: req.id },
      );
      return db;
    }

    case "movement.verifyReturn": {
      const actor = requireActor(db, profileId);
      const req = getRequest(db, command.requestId);
      requireAssignedWarden(actor, req.hostelId);
      requireVersion(req, command.expectedVersion);
      requireTransition(req, "verify_return");
      const hostel = db.hostels.find((h) => h.id === req.hostelId) ?? null;
      const config = geofenceConfigOf(hostel);
      const prevEvidence = req.returnEvidence;
      const hasGeofenceEvidence =
        req.state === "RETURN_PENDING" &&
        prevEvidence?.method === "geofence" &&
        prevEvidence.location?.eligible === true;

      let resolvedMethod: ReturnVerificationMethod;
      let manualReason: string | null = null;

      if (command.method === "geofence") {
        if (!hasGeofenceEvidence) {
          throw new DomainError(
            "GEOFENCE_REQUIRED",
            "The student must first confirm their return with a valid location check.",
          );
        }
        resolvedMethod = "geofence";
      } else if (command.method === "manual_override") {
        resolvedMethod = "manual_override";
      } else if (hasGeofenceEvidence) {
        resolvedMethod = "geofence";
      } else if (!config) {
        // Legacy hostel with no geofence configured keeps the simple confirm flow.
        resolvedMethod = "legacy";
      } else {
        resolvedMethod = "manual_override";
      }

      if (resolvedMethod === "manual_override") {
        if (config?.manualVerificationPolicy === "gps_only") {
          throw new DomainError(
            "MANUAL_VERIFICATION_BLOCKED",
            "This hostel requires a location-verified student return before the warden can confirm. Manual override is disabled by hostel policy.",
          );
        }
        const reason = (command.reason ?? "").trim();
        if (reason.length < 5) {
          throw new DomainError(
            "REASON_REQUIRED",
            "Enter a reason (at least 5 characters) for manual return verification.",
            "reason",
          );
        }
        manualReason = reason.slice(0, 500);
      }

      const prevState = req.state;
      const returnedMs = req.exitedAt ? Math.max(now.getTime(), new Date(req.exitedAt).getTime()) : now.getTime();
      const returnedIso = new Date(returnedMs).toISOString();
      const late = prevState === "OVERDUE" || req.overdueFlaggedAt !== null || returnedMs > new Date(req.expectedReturnAt).getTime();
      const early = returnedMs < new Date(req.expectedReturnAt).getTime();
      req.state = "RETURNED";
      req.returnedAt = returnedIso;
      req.returnVerifiedBy = actor.profileId;
      const note = (command.note ?? "").trim().slice(0, 500);
      req.returnEvidence = {
        ...(prevEvidence ?? {}),
        method: resolvedMethod,
        verifiedAt: at,
        verifiedBy: actor.profileId,
        verificationNote: manualReason
          ? note
            ? `${manualReason} — ${note}`
            : manualReason
          : note || null,
      };
      bump(req, at);
      writeEvent(db, req, "RETURN_VERIFIED", actor, at, manualReason, {
        earlyReturn: early,
        lateReturn: late,
        source: "warden-gate",
        verificationMethod: resolvedMethod,
        manualOverride: resolvedMethod === "manual_override",
        manualReason,
        geofenceDistanceM: prevEvidence?.location?.distanceM ?? null,
      });
      writeAudit(
        db,
        actor,
        "movement.verify_return",
        "exit_request",
        req.id,
        resolvedMethod === "manual_override"
          ? `${actor.fullName} manually verified ${studentName(db, req.studentId)}'s return: ${manualReason}`
          : `${actor.fullName} confirmed ${studentName(db, req.studentId)} returned`,
        at,
        {
          hostelId: req.hostelId,
          lateReturn: late,
          method: resolvedMethod,
          manualOverride: resolvedMethod === "manual_override",
          manualReason,
        },
      );
      notifyRequestStudent(
        db,
        req,
        "return_verified",
        "Return verified",
        resolvedMethod === "manual_override"
          ? `Your warden confirmed your return (manual verification: ${manualReason}). Movement closed.`
          : "Your warden confirmed your return. Movement closed.",
        at,
        { link: `/student/requests/${req.id}`, hostelId: req.hostelId, requestId: req.id },
      );
      return db;
    }

    case "system.sweepOverdue": {
      if (profileId) {
        // Any signed-in user may trigger the idempotent system sweep; verify active.
        requireActor(db, profileId);
      }
      for (const req of db.requests) {
        if (req.state !== "EXIT_VERIFIED") continue;
        if (new Date(req.expectedReturnAt).getTime() >= now.getTime()) continue;
        req.state = "OVERDUE";
        req.overdueFlaggedAt = at;
        bump(req, at);
        writeEvent(db, req, "OVERDUE_FLAGGED", null, at, null, { source: "system-sweep" });
        writeAudit(db, null, "system.overdue_sweep", "exit_request", req.id, `${studentName(db, req.studentId)} flagged overdue (expected back earlier)`, at, { hostelId: req.hostelId });
        notifyWardens(
          db,
          req.hostelId,
          "overdue_alert",
          `Overdue: ${studentName(db, req.studentId)}`,
          `${req.destination} · expected back before now. Please check.`,
          at,
          { link: "/warden/coming-back", requestId: req.id },
        );
        for (const ownerId of ownerProfileIds(db)) {
          writeNotification(
            db,
            ownerId,
            "overdue_alert",
            `Overdue student: ${studentName(db, req.studentId)}`,
            `${db.hostels.find((h) => h.id === req.hostelId)?.name ?? "Hostel"} · warden notified`,
            at,
            { link: "/owner/movement", hostelId: req.hostelId, requestId: req.id },
          );
        }
      }

      // Expected-return reminders (sent once per request, inside the configured lead window).
      if (db.settings.notificationRules.overdueAlerts !== false) {
        const leadMs = db.settings.returnReminderLeadMinutes * 60000;
        for (const req of db.requests) {
          if (req.state !== "EXIT_VERIFIED") continue;
          const until = new Date(req.expectedReturnAt).getTime() - now.getTime();
          if (until <= 0 || until > leadMs) continue;
          const alreadySent = db.notifications.some(
            (n) => n.type === "return_reminder" && n.requestId === req.id,
          );
          if (alreadySent) continue;
          notifyRequestStudent(
            db,
            req,
            "return_reminder",
            "Return reminder",
            `Expected back at the hostel by ${req.expectedReturnAt}. Please confirm your return when you are back.`,
            at,
            { link: `/student/requests/${req.id}`, hostelId: req.hostelId, requestId: req.id },
          );
        }
      }

      // Emergency escalation: open emergencies unacknowledged beyond the policy window.
      const escalationMs = db.settings.emergencyEscalationMinutes * 60000;
      for (const ev of db.emergencyEvents) {
        if (ev.status !== "open" || ev.escalatedAt) continue;
        if (now.getTime() - new Date(ev.createdAt).getTime() < escalationMs) continue;
        ev.escalatedAt = at;
        const hostelName = db.hostels.find((h) => h.id === ev.hostelId)?.name ?? "Hostel";
        writeAudit(
          db,
          null,
          "emergency.escalate",
          "emergency",
          ev.id,
          `Emergency ${ev.id} escalated — not acknowledged within ${db.settings.emergencyEscalationMinutes} min`,
          at,
          { hostelId: ev.hostelId, emergencyType: ev.type },
        );
        for (const ownerId of ownerProfileIds(db)) {
          writeNotification(
            db,
            ownerId,
            "emergency_escalated",
            `Emergency not acknowledged: ${studentName(db, ev.studentId)}`,
            `${hostelName} · ${ev.type} · raised more than ${db.settings.emergencyEscalationMinutes} min ago`,
            at,
            { link: "/owner/emergencies", hostelId: ev.hostelId },
          );
        }
        notifyWardens(
          db,
          ev.hostelId,
          "emergency_escalated",
          `Emergency still open: ${studentName(db, ev.studentId)}`,
          "Please acknowledge and respond now. The owner has been notified.",
          at,
          { link: "/warden/emergencies" },
        );
      }
      return db;
    }

    case "correction.request": {
      const actor = requireActor(db, profileId);
      const req = getRequest(db, command.requestId);
      // Scope check: owner student, assigned warden or super admin.
      const allowed = can(actor, "correction.request", {
        requestStudentId: req.studentId,
        requestHostelId: req.hostelId,
        requestState: req.state,
      });
      if (!allowed) throw new DomainError("FORBIDDEN", "You cannot request a correction for this record.");
      const data = parseOrThrow(correctionRequestSchema, {
        reason: command.reason,
        proposedChanges: command.proposedChanges,
      });
      const correction = {
        id: newId("corr"),
        requestId: req.id,
        requestedBy: actor.profileId,
        reason: data.reason,
        proposedChanges: data.proposedChanges as CorrectionPatch,
        status: "pending" as const,
        reviewedBy: null,
        reviewedAt: null,
        reviewNote: null,
        createdAt: at,
      };
      db.corrections.push(correction);
      writeAudit(db, actor, "correction.request", "exit_request", req.id, `${actor.fullName} requested a correction to ${Object.keys(data.proposedChanges).join(", ")}`, at, {
        correctionId: correction.id,
        hostelId: req.hostelId,
        fields: Object.keys(data.proposedChanges),
      });
      for (const ownerId of ownerProfileIds(db)) {
        if (ownerId === actor.profileId) continue;
        writeNotification(
          db,
          ownerId,
          "correction",
          `Correction requested by ${actor.fullName}`,
          `${studentName(db, req.studentId)} · ${Object.keys(data.proposedChanges).join(", ")}`,
          at,
          { link: "/owner/corrections", hostelId: req.hostelId, requestId: req.id },
        );
      }
      return db;
    }

    case "correction.review": {
      const actor = requireOwner(db, profileId);
      const correction = db.corrections.find((c) => c.id === command.correctionId);
      if (!correction) throw new DomainError("NOT_FOUND", "Correction request not found.");
      if (correction.status !== "pending") {
        throw new DomainError("INVALID_TRANSITION", "This correction request was already reviewed.");
      }
      if (correction.requestedBy === actor.profileId) {
        throw new DomainError("FORBIDDEN", "You cannot review your own correction request.");
      }
      const req = getRequest(db, correction.requestId);
      // Allow-list re-validation of the patch before applying.
      const patch = parseOrThrow(correctionPatchSchema, correction.proposedChanges) as CorrectionPatch;
      const note = (command.note ?? "").trim() || null;
      if (command.approve) {
        correction.status = "approved";
        correction.reviewedBy = actor.profileId;
        correction.reviewedAt = at;
        correction.reviewNote = note;
        req.correctedFields = { ...req.correctedFields, ...patch };
        bump(req, at);
        writeAudit(db, actor, "correction.approve", "exit_request", req.id, `${actor.fullName} approved a correction to ${Object.keys(patch).join(", ")}`, at, {
          correctionId: correction.id,
          fields: Object.keys(patch),
        });
      } else {
        correction.status = "rejected";
        correction.reviewedBy = actor.profileId;
        correction.reviewedAt = at;
        correction.reviewNote = note;
        writeAudit(db, actor, "correction.reject", "exit_request", req.id, `${actor.fullName} rejected a correction request`, at, {
          correctionId: correction.id,
        });
      }
      const leadProfileId = studentOf(db, req.studentId).profileId;
      const correctionTitle = command.approve ? "Correction approved" : "Correction rejected";
      const correctionBody = `${studentName(db, req.studentId)} · ${note ?? (command.approve ? "The corrected values are now shown as an audited overlay." : "No changes were applied.")}`;
      const correctionOpts = {
        link: actor.role === "super_admin" ? "/owner/corrections" : `/student/requests/${req.id}`,
        hostelId: req.hostelId,
        requestId: req.id,
      };
      writeNotification(db, correction.requestedBy, "correction", correctionTitle, correctionBody, at, correctionOpts);
      if (correction.requestedBy === leadProfileId) {
        // Mirrors `private.mirror_request_notification` in SQL (companions see the decision).
        mirrorToCompanions(db, req, leadProfileId, "correction", correctionTitle, correctionBody, at, correctionOpts);
      }
      return db;
    }

    case "emergency.report": {
      const actor = requireActor(db, profileId);
      if (actor.role !== "student" || !actor.studentId) {
        throw new DomainError("FORBIDDEN", "Only students can raise an emergency report.");
      }
      const input = parseOrThrow(emergencyReportSchema, {
        type: command.emergencyType ?? "contact_warden",
        note: command.note ?? "",
      });
      const student = studentOf(db, actor.studentId);
      const existingOpen = db.emergencyEvents.find(
        (e) => e.studentId === student.id && e.status !== "resolved",
      );
      if (existingOpen) {
        throw new DomainError(
          "DUPLICATE_ACTIVE_REQUEST",
          "You already have an active emergency report. The warden has been alerted — please wait for a response.",
        );
      }
      const note = (input.note ?? "").trim().slice(0, 500);
      const emergency: EmergencyEvent = {
        id: newId("emg"),
        studentId: student.id,
        hostelId: student.hostelId,
        type: input.type as EmergencyType,
        note,
        status: "open",
        createdAt: at,
        acknowledgedAt: null,
        acknowledgedBy: null,
        resolvedAt: null,
        resolvedBy: null,
        resolutionNote: null,
        escalatedAt: null,
        source: "student-app",
      };
      db.emergencyEvents.push(emergency);
      const hostelName = db.hostels.find((h) => h.id === student.hostelId)?.name ?? "Hostel";
      const portalPhone = "the hostel warden office";
      const body = note || "The student requested emergency help. Please contact them immediately.";
      writeAudit(db, actor, "emergency.report", "emergency", emergency.id, `${actor.fullName} raised a ${emergency.type} emergency`, at, {
        hostelId: student.hostelId,
        studentId: student.id,
        emergencyType: emergency.type,
        note: note || null,
      });
      notifyWardens(
        db,
        student.hostelId,
        "emergency",
        `EMERGENCY (${emergency.type}): ${actor.fullName}`,
        body,
        at,
        { link: "/warden/emergencies" },
      );
      if (db.settings.notificationRules.emergencyAlerts !== false) {
        for (const ownerId of ownerProfileIds(db)) {
          writeNotification(
            db,
            ownerId,
            "emergency",
            `Emergency report (${emergency.type}): ${actor.fullName}`,
            `${hostelName} · ${body}`,
            at,
            { link: "/owner/emergencies", hostelId: student.hostelId },
          );
        }
      }
      // Reassure the student with in-app guidance. No external emergency service is contacted automatically.
      writeNotification(
        db,
        actor.profileId,
        "emergency",
        "Emergency report sent",
        `Your warden has been alerted. If you are in immediate danger, call local emergency services or ${portalPhone} directly. HOSTELOS does not contact external emergency services automatically.`,
        at,
        { link: "/student/emergency", hostelId: student.hostelId },
      );
      return db;
    }

    case "emergency.acknowledge": {
      const actor = requireActor(db, profileId);
      const emergency = db.emergencyEvents.find((e) => e.id === command.emergencyId);
      if (!emergency) throw new DomainError("NOT_FOUND", "Emergency report not found.");
      if (
        !can(actor, "emergency.acknowledge", {
          emergencyHostelId: emergency.hostelId,
          emergencyStatus: emergency.status,
        })
      ) {
        throw new DomainError("FORBIDDEN", "You cannot acknowledge this emergency report.");
      }
      if (emergency.status !== "open") {
        throw new DomainError("INVALID_TRANSITION", "This emergency report has already been acknowledged.");
      }
      emergency.status = "acknowledged";
      emergency.acknowledgedAt = at;
      emergency.acknowledgedBy = actor.profileId;
      const student = studentOf(db, emergency.studentId);
      writeAudit(
        db,
        actor,
        "emergency.acknowledge",
        "emergency",
        emergency.id,
        `${actor.fullName} acknowledged ${studentName(db, emergency.studentId)}'s ${emergency.type} emergency`,
        at,
        { hostelId: emergency.hostelId, emergencyType: emergency.type, note: command.note ?? null },
      );
      writeNotification(
        db,
        student.profileId,
        "emergency_acknowledged",
        "Warden acknowledged your emergency",
        `${actor.fullName} has seen your report and is responding. Keep your phone reachable.`,
        at,
        { link: "/student/emergency", hostelId: emergency.hostelId },
      );
      return db;
    }

    case "emergency.resolve": {
      const actor = requireActor(db, profileId);
      const emergency = db.emergencyEvents.find((e) => e.id === command.emergencyId);
      if (!emergency) throw new DomainError("NOT_FOUND", "Emergency report not found.");
      if (
        !can(actor, "emergency.resolve", {
          emergencyHostelId: emergency.hostelId,
          emergencyStatus: emergency.status,
        })
      ) {
        throw new DomainError("FORBIDDEN", "You cannot resolve this emergency report.");
      }
      if (emergency.status === "resolved") {
        throw new DomainError("INVALID_TRANSITION", "This emergency report is already resolved.");
      }
      const note = (command.note ?? "").trim().slice(0, 500);
      emergency.status = "resolved";
      emergency.resolvedAt = at;
      emergency.resolvedBy = actor.profileId;
      emergency.resolutionNote = note || null;
      const student = studentOf(db, emergency.studentId);
      writeAudit(
        db,
        actor,
        "emergency.resolve",
        "emergency",
        emergency.id,
        `${actor.fullName} resolved ${studentName(db, emergency.studentId)}'s ${emergency.type} emergency`,
        at,
        { hostelId: emergency.hostelId, emergencyType: emergency.type, note: note || null },
      );
      writeNotification(
        db,
        student.profileId,
        "emergency_resolved",
        "Emergency resolved",
        note ? `Your warden marked this emergency as resolved: ${note}` : "Your warden marked this emergency as resolved. Stay safe.",
        at,
        { link: "/student/emergency", hostelId: emergency.hostelId },
      );
      for (const ownerId of ownerProfileIds(db)) {
        if (ownerId === actor.profileId) continue;
        writeNotification(
          db,
          ownerId,
          "emergency_resolved",
          `Emergency resolved: ${studentName(db, emergency.studentId)}`,
          `${db.hostels.find((h) => h.id === emergency.hostelId)?.name ?? "Hostel"} · ${emergency.type}${note ? ` · ${note}` : ""}`,
          at,
          { link: "/owner/emergencies", hostelId: emergency.hostelId },
        );
      }
      return db;
    }

    // ───────────────────────────── Admin ─────────────────────────────

    case "admin.createHostel": {
      const actor = requireManager(db, profileId, "hostel.manage");
      const input = parseOrThrow(hostelCreateSchema, command.input);
      if (!db.campuses.some((c) => c.id === input.campusId)) {
        throw new DomainError("VALIDATION", "Choose a valid campus.", "campusId");
      }
      if (db.hostels.some((h) => h.code.toLowerCase() === input.code.toLowerCase())) {
        throw new DomainError("VALIDATION", "A hostel with this code already exists.", "code");
      }
      const hostel = {
        id: newId("hostel"),
        campusId: input.campusId,
        name: input.name,
        code: input.code.toUpperCase(),
        type: input.type as "boys" | "girls" | "pg" | "staff",
        capacity: input.capacity,
        address: input.address ?? "",
        status: "active" as const,
        createdAt: at,
      };
      db.hostels.push(hostel);
      writeAudit(db, actor, "hostel.create", "hostel", hostel.id, `Hostel created: ${hostel.name} (${hostel.code})`, at, {
        capacity: hostel.capacity,
        type: hostel.type,
      });
      return db;
    }

    case "admin.updateHostel": {
      const actor = requireManager(db, profileId, "hostel.manage");
      const hostel = db.hostels.find((h) => h.id === command.hostelId);
      if (!hostel) throw new DomainError("NOT_FOUND", "Hostel not found.");
      const patch = parseOrThrow(hostelPatchSchema, command.patch);
      if (patch.code && db.hostels.some((h) => h.id !== hostel.id && h.code.toLowerCase() === patch.code!.toLowerCase())) {
        throw new DomainError("VALIDATION", "A hostel with this code already exists.", "code");
      }
      const nextLat = patch.latitude !== undefined ? patch.latitude : (hostel.latitude ?? null);
      const nextLng = patch.longitude !== undefined ? patch.longitude : (hostel.longitude ?? null);
      if ((nextLat === null) !== (nextLng === null)) {
        throw new DomainError(
          "VALIDATION",
          "Set both latitude and longitude to enable the geofence (or clear both).",
          nextLat === null ? "latitude" : "longitude",
        );
      }
      if (patch.name !== undefined) hostel.name = patch.name;
      if (patch.code !== undefined) hostel.code = patch.code.toUpperCase();
      if (patch.type !== undefined) hostel.type = patch.type;
      if (patch.capacity !== undefined) hostel.capacity = patch.capacity;
      if (patch.address !== undefined) hostel.address = patch.address;
      if (patch.status !== undefined) hostel.status = patch.status;
      if (patch.latitude !== undefined) hostel.latitude = patch.latitude;
      if (patch.longitude !== undefined) hostel.longitude = patch.longitude;
      if (patch.geofenceRadiusM !== undefined) hostel.geofenceRadiusM = patch.geofenceRadiusM;
      if (patch.accuracyThresholdM !== undefined) hostel.accuracyThresholdM = patch.accuracyThresholdM;
      if (patch.freshnessThresholdS !== undefined) hostel.freshnessThresholdS = patch.freshnessThresholdS;
      if (patch.manualVerificationPolicy !== undefined) {
        hostel.manualVerificationPolicy = patch.manualVerificationPolicy;
      }
      writeAudit(db, actor, "hostel.update", "hostel", hostel.id, `Hostel updated: ${hostel.name} (${hostel.code})`, at, {
        fields: Object.keys(patch),
      });
      if (
        patch.latitude !== undefined ||
        patch.longitude !== undefined ||
        patch.geofenceRadiusM !== undefined ||
        patch.accuracyThresholdM !== undefined ||
        patch.freshnessThresholdS !== undefined ||
        patch.manualVerificationPolicy !== undefined
      ) {
        writeAudit(db, actor, "hostel.geofence_update", "hostel", hostel.id, `Geofence configuration updated for ${hostel.name}`, at, {
          latitude: hostel.latitude ?? null,
          longitude: hostel.longitude ?? null,
          geofenceRadiusM: hostel.geofenceRadiusM ?? null,
          accuracyThresholdM: hostel.accuracyThresholdM ?? null,
          freshnessThresholdS: hostel.freshnessThresholdS ?? null,
          manualVerificationPolicy: hostel.manualVerificationPolicy ?? null,
        });
      }
      return db;
    }

    case "admin.archiveHostel": {
      const actor = requireManager(db, profileId, "hostel.manage");
      const hostel = db.hostels.find((h) => h.id === command.hostelId);
      if (!hostel) throw new DomainError("NOT_FOUND", "Hostel not found.");
      hostel.status = command.archived ? "archived" : "active";
      writeAudit(
        db,
        actor,
        command.archived ? "hostel.archive" : "hostel.restore",
        "hostel",
        hostel.id,
        `${hostel.name} ${command.archived ? "archived" : "restored"} (history kept)`,
        at,
      );
      return db;
    }

    case "admin.createWarden": {
      const actor = requireManager(db, profileId, "warden.manage");
      const input = parseOrThrow(wardenCreateSchema, command.input);
      const email = input.email.toLowerCase();
      if (db.profiles.some((p) => p.email.toLowerCase() === email)) {
        throw new DomainError("VALIDATION", "A user with this email already exists.", "email");
      }
      for (const hid of input.hostelIds) {
        if (!db.hostels.some((h) => h.id === hid)) {
          throw new DomainError("VALIDATION", "One of the selected hostels no longer exists.", "hostelIds");
        }
      }
      let employeeId = input.employeeId?.trim() || "";
      if (!employeeId) {
        let n = 1000 + db.wardens.length + 1;
        while (db.wardens.some((w) => w.employeeId === `W-${n}`)) n += 1;
        employeeId = `W-${n}`;
      } else if (db.wardens.some((w) => w.employeeId === employeeId)) {
        throw new DomainError("VALIDATION", "This employee ID is already in use.", "employeeId");
      }
      const newProfileId = newId("p");
      db.profiles.push({
        id: newProfileId,
        role: "warden",
        fullName: input.fullName,
        email,
        phone: "",
        status: "active",
        createdAt: at,
      });
      db.preferences[newProfileId] = defaultPreferences();
      const warden = {
        id: newId("w"),
        profileId: newProfileId,
        employeeId,
        status: "active" as const,
        hostelIds: [...input.hostelIds],
        trainingCompleted: false,
        createdAt: at,
      };
      db.wardens.push(warden);
      writeAudit(db, actor, "warden.create", "warden", warden.id, `Warden created: ${input.fullName} (${employeeId})`, at, {
        profileId: newProfileId,
        hostelIds: warden.hostelIds,
      });
      return db;
    }

    case "admin.updateWarden": {
      const actor = requireManager(db, profileId, "warden.manage");
      const warden = db.wardens.find((w) => w.id === command.wardenId);
      if (!warden) throw new DomainError("NOT_FOUND", "Warden not found.");
      const patch = parseOrThrow(wardenPatchSchema, command.patch);
      const profile = db.profiles.find((p) => p.id === warden.profileId);
      if (patch.hostelIds) {
        for (const hid of patch.hostelIds) {
          if (!db.hostels.some((h) => h.id === hid)) {
            throw new DomainError("VALIDATION", "One of the selected hostels no longer exists.", "hostelIds");
          }
        }
      }
      if (patch.fullName && profile) profile.fullName = patch.fullName;
      if (patch.employeeId) {
        if (db.wardens.some((w) => w.id !== warden.id && w.employeeId === patch.employeeId)) {
          throw new DomainError("VALIDATION", "This employee ID is already in use.", "employeeId");
        }
        warden.employeeId = patch.employeeId;
      }
      if (patch.hostelIds) warden.hostelIds = Array.from(new Set(patch.hostelIds));
      if (patch.status) {
        warden.status = patch.status;
        if (profile) profile.status = patch.status === "active" ? "active" : "inactive";
      }
      if (patch.trainingCompleted !== undefined) warden.trainingCompleted = patch.trainingCompleted;
      if (patch.responsibilities !== undefined) {
        const allowed = new Set(warden.hostelIds);
        const cleaned: WardenResponsibility[] = [];
        for (const item of patch.responsibilities) {
          if (!allowed.has(item.hostelId)) {
            throw new DomainError("VALIDATION", "Floor/block responsibilities must belong to a hostel assigned to this warden.", "responsibilities");
          }
          const floors = Array.from(new Set(item.floors.map((f) => f.trim()).filter(Boolean)));
          if (floors.length > 0) cleaned.push({ hostelId: item.hostelId, floors });
        }
        warden.responsibilities = cleaned;
      }
      if (patch.hostelIds !== undefined && patch.responsibilities === undefined && warden.responsibilities) {
        // Hostel assignment changed without new responsibilities: drop entries
        // for hostels the warden is no longer assigned to (server parity).
        const allowed = new Set(warden.hostelIds);
        warden.responsibilities = warden.responsibilities.filter((r) => allowed.has(r.hostelId));
      }
      writeAudit(db, actor, "warden.update", "warden", warden.id, `Warden updated: ${profile?.fullName ?? warden.employeeId}`, at, {
        fields: Object.keys(patch),
        status: warden.status,
        hostelIds: warden.hostelIds,
      });
      return db;
    }

    case "admin.setWardenHostels": {
      const actor = requireManager(db, profileId, "warden.manage");
      const warden = db.wardens.find((w) => w.id === command.wardenId);
      if (!warden) throw new DomainError("NOT_FOUND", "Warden not found.");
      for (const hid of command.hostelIds) {
        if (!db.hostels.some((h) => h.id === hid)) {
          throw new DomainError("VALIDATION", "One of the selected hostels no longer exists.", "hostelIds");
        }
      }
      warden.hostelIds = Array.from(new Set(command.hostelIds));
      const names = warden.hostelIds
        .map((id) => db.hostels.find((h) => h.id === id)?.name)
        .filter(Boolean)
        .join(", ");
      writeAudit(db, actor, "warden.assign", "warden", warden.id, `${profileName(db, warden.profileId)} assigned to: ${names || "no hostels"}`, at, {
        hostelIds: warden.hostelIds,
      });
      return db;
    }

    case "admin.resetWardenAccess": {
      const actor = requireManager(db, profileId, "warden.manage");
      const warden = db.wardens.find((w) => w.id === command.wardenId);
      if (!warden) throw new DomainError("NOT_FOUND", "Warden not found.");
      writeAudit(db, actor, "warden.reset_access", "warden", warden.id, `Access reset for ${profileName(db, warden.profileId)} (sign-in credentials reset out-of-band)`, at);
      writeNotification(
        db,
        warden.profileId,
        "admin",
        "Your access was reset",
        "The owner reset your sign-in access. Contact the hostel office to set a new password.",
        at,
        { link: "/warden/settings" },
      );
      return db;
    }

    case "admin.createStudent": {
      const actor = requireOwner(db, profileId);
      const input = parseOrThrow(studentCreateSchema, command.input);
      if (db.students.some((s) => s.rollNo.toLowerCase() === input.rollNo.toLowerCase())) {
        throw new DomainError("VALIDATION", "A student with this roll number already exists.", "rollNo");
      }
      if (!db.departments.some((d) => d.id === input.departmentId)) {
        throw new DomainError("VALIDATION", "Choose a valid department.", "departmentId");
      }
      if (!db.hostels.some((h) => h.id === input.hostelId)) {
        throw new DomainError("VALIDATION", "Choose a valid hostel.", "hostelId");
      }
      if (input.roomId) {
        const room = db.rooms.find((r) => r.id === input.roomId);
        if (!room || room.hostelId !== input.hostelId) {
          throw new DomainError("VALIDATION", "The room does not belong to this hostel.", "roomId");
        }
      }
      const email = (input.email ?? `${input.rollNo.toLowerCase()}@student.hostelos.demo`).toLowerCase();
      if (db.profiles.some((p) => p.email.toLowerCase() === email)) {
        throw new DomainError("VALIDATION", "A user with this email already exists.", "email");
      }
      const newProfileId = newId("p");
      db.profiles.push({
        id: newProfileId,
        role: "student",
        fullName: input.fullName,
        email,
        phone: "",
        status: "active",
        createdAt: at,
      });
      db.preferences[newProfileId] = defaultPreferences();
      const student = {
        id: newId("stu"),
        profileId: newProfileId,
        rollNo: input.rollNo.toUpperCase(),
        departmentId: input.departmentId,
        year: input.year,
        hostelId: input.hostelId,
        roomId: input.roomId ?? null,
        status: "active" as const,
        joinedAt: at,
        guardian: null,
      };
      db.students.push(student);
      writeAudit(db, actor, "student.create", "student", student.id, `Student created: ${input.fullName} (${student.rollNo})`, at, {
        hostelId: student.hostelId,
        profileId: newProfileId,
      });
      return db;
    }

    case "admin.updateStudent": {
      const actor = requireOwner(db, profileId);
      const student = db.students.find((s) => s.id === command.studentId);
      if (!student) throw new DomainError("NOT_FOUND", "Student not found.");
      const patch = parseOrThrow(studentPatchSchema, command.patch);
      const profile = db.profiles.find((p) => p.id === student.profileId);
      if (patch.departmentId && !db.departments.some((d) => d.id === patch.departmentId)) {
        throw new DomainError("VALIDATION", "Choose a valid department.", "departmentId");
      }
      const nextHostelId = patch.hostelId ?? student.hostelId;
      if (patch.hostelId && !db.hostels.some((h) => h.id === patch.hostelId)) {
        throw new DomainError("VALIDATION", "Choose a valid hostel.", "hostelId");
      }
      let nextRoomId: string | null | undefined = patch.roomId;
      if (patch.hostelId && patch.hostelId !== student.hostelId && patch.roomId === undefined) {
        nextRoomId = null;
      }
      if (nextRoomId) {
        const room = db.rooms.find((r) => r.id === nextRoomId);
        if (!room || room.hostelId !== nextHostelId) {
          throw new DomainError("VALIDATION", "The room does not belong to this hostel.", "roomId");
        }
      }
      if (patch.email && db.profiles.some((p) => p.id !== student.profileId && p.email.toLowerCase() === patch.email!.toLowerCase())) {
        throw new DomainError("VALIDATION", "A user with this email already exists.", "email");
      }
      if (patch.fullName && profile) profile.fullName = patch.fullName;
      if (patch.email && profile) profile.email = patch.email.toLowerCase();
      if (patch.phone !== undefined && profile) profile.phone = patch.phone;
      if (patch.departmentId) student.departmentId = patch.departmentId;
      if (patch.year !== undefined) student.year = patch.year;
      if (patch.hostelId) student.hostelId = patch.hostelId;
      if (nextRoomId !== undefined) student.roomId = nextRoomId;
      if (patch.status) {
        student.status = patch.status;
        if (profile) profile.status = patch.status === "active" ? "active" : "inactive";
      }
      writeAudit(db, actor, "student.update", "student", student.id, `Student updated: ${profile?.fullName ?? student.rollNo}`, at, {
        fields: Object.keys(patch),
      });
      return db;
    }

    case "admin.assignRoom": {
      const actor = requireOwner(db, profileId);
      const student = db.students.find((s) => s.id === command.studentId);
      if (!student) throw new DomainError("NOT_FOUND", "Student not found.");
      if (command.roomId !== null) {
        const room = db.rooms.find((r) => r.id === command.roomId);
        if (!room) throw new DomainError("VALIDATION", "Room not found.", "roomId");
        if (room.hostelId !== student.hostelId) {
          throw new DomainError("VALIDATION", "The room does not belong to the student's hostel.", "roomId");
        }
      }
      const before = student.roomId;
      student.roomId = command.roomId;
      const roomLabel = command.roomId ? db.rooms.find((r) => r.id === command.roomId)?.number ?? command.roomId : "Unassigned";
      writeAudit(db, actor, "student.assign_room", "student", student.id, `Room for ${studentName(db, student.id)} set to ${roomLabel}`, at, {
        before,
        after: command.roomId,
      });
      return db;
    }

    case "admin.updateSettings": {
      const actor = requireOwner(db, profileId);
      const patch = parseOrThrow(settingsPatchFull, command.patch);
      const next: Settings = { ...db.settings };
      if (patch.graceMinutes !== undefined) next.graceMinutes = patch.graceMinutes;
      if (patch.maxActiveRequests !== undefined) next.maxActiveRequests = patch.maxActiveRequests;
      if (patch.emergencyRequiresApproval !== undefined) next.emergencyRequiresApproval = patch.emergencyRequiresApproval;
      if (patch.retentionDays !== undefined) next.retentionDays = patch.retentionDays;
      if (patch.approvalSlaMinutes !== undefined) next.approvalSlaMinutes = patch.approvalSlaMinutes;
      if (patch.emergencyEscalationMinutes !== undefined) next.emergencyEscalationMinutes = patch.emergencyEscalationMinutes;
      if (patch.returnReminderLeadMinutes !== undefined) next.returnReminderLeadMinutes = patch.returnReminderLeadMinutes;
      if (patch.notificationRules) {
        next.notificationRules = { ...next.notificationRules, ...patch.notificationRules };
      }
      db.settings = next;
      writeAudit(db, actor, "settings.update", "settings", db.institution.id, "Institutional settings updated", at, {
        fields: Object.keys(patch),
      });
      return db;
    }

    case "admin.updateInstitution": {
      const actor = requireOwner(db, profileId);
      const patch = parseOrThrow(institutionPatchSchema, command.patch);
      Object.assign(db.institution, patch);
      writeAudit(db, actor, "institution.update", "institution", db.institution.id, `Institution profile updated: ${db.institution.name}`, at, {
        fields: Object.keys(patch),
      });
      return db;
    }

    case "admin.addHoliday": {
      const actor = requireOwner(db, profileId);
      const input = parseOrThrow(holidaySchema, { name: command.name, date: command.date });
      if (db.holidays.some((h) => h.date === input.date && h.name.toLowerCase() === input.name.toLowerCase())) {
        throw new DomainError("VALIDATION", "This holiday already exists.", "name");
      }
      const holiday = { id: newId("hol"), name: input.name, date: input.date };
      db.holidays.push(holiday);
      db.holidays.sort((a, b) => a.date.localeCompare(b.date));
      writeAudit(db, actor, "holiday.create", "holiday", holiday.id, `Holiday added: ${holiday.name} (${holiday.date})`, at);
      return db;
    }

    case "admin.removeHoliday": {
      const actor = requireOwner(db, profileId);
      const holiday = db.holidays.find((h) => h.id === command.holidayId);
      if (!holiday) throw new DomainError("NOT_FOUND", "Holiday not found.");
      db.holidays = db.holidays.filter((h) => h.id !== command.holidayId);
      writeAudit(db, actor, "holiday.remove", "holiday", holiday.id, `Holiday removed: ${holiday.name} (${holiday.date})`, at);
      return db;
    }

    case "admin.announce": {
      const actor = requireActor(db, profileId);
      const input = parseOrThrow(announceSchema, {
        title: command.title,
        body: command.body,
        hostelId: command.hostelId ?? null,
        pinned: command.pinned ?? false,
      });
      const hostelId = input.hostelId ?? null;
      if (!can(actor, "announcement.create", { hostelId: hostelId ?? undefined })) {
        throw new DomainError("FORBIDDEN", "You cannot post announcements for this hostel.");
      }
      if (actor.role === "warden") {
        if (!hostelId) throw new DomainError("VALIDATION", "Choose one of your assigned hostels.", "hostelId");
      } else if (hostelId && !db.hostels.some((h) => h.id === hostelId)) {
        throw new DomainError("VALIDATION", "Hostel not found.", "hostelId");
      }
      const announcement = {
        id: newId("ann"),
        hostelId,
        title: input.title,
        body: input.body,
        createdBy: actor.profileId,
        createdAt: at,
        pinned: input.pinned ?? false,
      };
      db.announcements.unshift(announcement);
      writeAudit(db, actor, "announcement.create", "announcement", announcement.id, `${actor.fullName} posted announcement: ${announcement.title}`, at, {
        hostelId,
      });
      const recipients = db.students
        .filter((s) => s.status === "active" && (!hostelId || s.hostelId === hostelId))
        .map((s) => s.profileId);
      for (const pid of recipients) {
        writeNotification(db, pid, "announcement", announcement.title, announcement.body, at, {
          link: "/student/notifications",
          hostelId,
        });
      }
      return db;
    }

    // ───────────────────────── Assistant monitor + hostel staff ─────────────────────────

    case "admin.createMonitor": {
      const actor = requireOwner(db, profileId);
      const input = parseOrThrow(createMonitorSchema, command.input);
      const email = input.email.toLowerCase();
      if (db.profiles.some((p) => p.email.toLowerCase() === email)) {
        throw new DomainError("VALIDATION", "A user with this email already exists.", "email");
      }
      const newProfileId = newId("p");
      db.profiles.push({
        id: newProfileId,
        role: "monitor",
        fullName: input.fullName,
        email,
        phone: input.phone,
        status: "active",
        createdAt: at,
      });
      db.preferences[newProfileId] = defaultPreferences();
      writeAudit(
        db,
        actor,
        "monitor.create",
        "profile",
        newProfileId,
        `Assistant monitor created: ${input.fullName} (${email})`,
        at,
        { email, profileId: newProfileId },
      );
      return db;
    }

    case "admin.setMonitorStatus": {
      const actor = requireOwner(db, profileId);
      const input = parseOrThrow(monitorStatusSchema, {
        profileId: command.profileId,
        status: command.status,
      });
      const profile = db.profiles.find((p) => p.id === input.profileId && p.role === "monitor");
      if (!profile) throw new DomainError("NOT_FOUND", "Assistant monitor not found.");
      profile.status = input.status;
      writeAudit(
        db,
        actor,
        "monitor.status",
        "profile",
        profile.id,
        `Assistant monitor ${input.status === "active" ? "activated" : "deactivated"}: ${profile.fullName}`,
        at,
        { status: profile.status },
      );
      return db;
    }

    case "admin.createStaff": {
      const actor = requireManager(db, profileId, "staff.manage");
      const input = parseOrThrow(staffCreateSchema, command.input);
      const hostel = db.hostels.find((h) => h.id === input.hostelId);
      if (!hostel) throw new DomainError("VALIDATION", "Choose a valid hostel.", "hostelId");
      let employeeId = input.employeeId?.trim() || "";
      if (!employeeId) {
        employeeId = nextStaffEmployeeId(db);
      } else if (db.staff.some((s) => s.employeeId === employeeId)) {
        throw new DomainError("VALIDATION", "This employee ID is already in use.", "employeeId");
      }
      const member: StaffMember = {
        id: newId("staff"),
        hostelId: hostel.id,
        fullName: input.fullName,
        role: input.role as StaffRole,
        employeeId,
        phone: input.phone,
        status: "active",
        createdAt: at,
      };
      db.staff.push(member);
      writeAudit(
        db,
        actor,
        "staff.create",
        "staff",
        member.id,
        `Staff added: ${member.fullName} (${member.role}) at ${hostel.name}`,
        at,
        { hostelId: hostel.id, role: member.role, employeeId },
      );
      return db;
    }

    case "admin.generateStaff": {
      const actor = requireManager(db, profileId, "staff.manage");
      const hostel = db.hostels.find((h) => h.id === command.hostelId);
      if (!hostel) throw new DomainError("VALIDATION", "Choose a valid hostel.", "hostelId");
      const role = parseOrThrow(staffRoleSchema, command.role) as StaffRole;
      const existingNames = new Set(db.staff.map((s) => s.fullName));
      const fullName = uniqueGeneratedName(GENERATED_STAFF_NAMES, existingNames, db.staff.length);
      const member: StaffMember = {
        id: newId("staff"),
        hostelId: hostel.id,
        fullName,
        role,
        employeeId: nextStaffEmployeeId(db),
        phone: `+91 00000 5${String(1000 + db.staff.length + 1).slice(-4)}`,
        status: "active",
        createdAt: at,
      };
      db.staff.push(member);
      writeAudit(
        db,
        actor,
        "staff.generate",
        "staff",
        member.id,
        `Staff generated: ${member.fullName} (${role}) for ${hostel.name}`,
        at,
        { hostelId: hostel.id, role, employeeId: member.employeeId },
      );
      return db;
    }

    case "admin.updateStaff": {
      const actor = requireManager(db, profileId, "staff.manage");
      const member = db.staff.find((s) => s.id === command.staffId);
      if (!member) throw new DomainError("NOT_FOUND", "Staff member not found.");
      const patch = parseOrThrow(staffPatchSchema, command.patch);
      if (patch.hostelId) {
        if (!db.hostels.some((h) => h.id === patch.hostelId)) {
          throw new DomainError("VALIDATION", "Choose a valid hostel.", "hostelId");
        }
        member.hostelId = patch.hostelId;
      }
      if (patch.employeeId && db.staff.some((s) => s.id !== member.id && s.employeeId === patch.employeeId)) {
        throw new DomainError("VALIDATION", "This employee ID is already in use.", "employeeId");
      }
      if (patch.fullName !== undefined) member.fullName = patch.fullName;
      if (patch.role !== undefined) member.role = patch.role as StaffRole;
      if (patch.employeeId !== undefined) member.employeeId = patch.employeeId;
      if (patch.phone !== undefined) member.phone = patch.phone;
      if (patch.status !== undefined) member.status = patch.status;
      writeAudit(
        db,
        actor,
        "staff.update",
        "staff",
        member.id,
        `Staff updated: ${member.fullName} (${member.employeeId})`,
        at,
        { fields: Object.keys(patch), hostelId: member.hostelId, status: member.status },
      );
      return db;
    }

    case "admin.assignStaff": {
      const actor = requireManager(db, profileId, "staff.manage");
      const member = db.staff.find((s) => s.id === command.staffId);
      if (!member) throw new DomainError("NOT_FOUND", "Staff member not found.");
      const hostel = db.hostels.find((h) => h.id === command.hostelId);
      if (!hostel) throw new DomainError("VALIDATION", "Choose a valid hostel.", "hostelId");
      member.hostelId = hostel.id;
      writeAudit(
        db,
        actor,
        "staff.assign",
        "staff",
        member.id,
        `${member.fullName} assigned to ${hostel.name}`,
        at,
        { hostelId: hostel.id },
      );
      return db;
    }

    case "admin.generateWardens": {
      const actor = requireManager(db, profileId, "warden.manage");
      const hostel = db.hostels.find((h) => h.id === command.hostelId);
      if (!hostel) throw new DomainError("VALIDATION", "Choose a valid hostel.", "hostelId");
      const code = hostel.code.toLowerCase();
      let n = 1;
      while (
        db.profiles.some((p) => p.email.toLowerCase() === `warden.${code}.${n}@hostelos.demo`)
      ) {
        n += 1;
      }
      const email = `warden.${code}.${n}@hostelos.demo`;
      const existingWardenNames = new Set(
        db.wardens
          .map((w) => db.profiles.find((p) => p.id === w.profileId)?.fullName)
          .filter((x): x is string => Boolean(x)),
      );
      const fullName = uniqueGeneratedName(GENERATED_WARDEN_NAMES, existingWardenNames, db.wardens.length);
      const newProfileId = newId("p");
      db.profiles.push({
        id: newProfileId,
        role: "warden",
        fullName,
        email,
        phone: "",
        status: "active",
        createdAt: at,
      });
      db.preferences[newProfileId] = defaultPreferences();
      const warden = {
        id: newId("w"),
        profileId: newProfileId,
        employeeId: nextWardenEmployeeId(db),
        status: "active" as const,
        hostelIds: [hostel.id],
        trainingCompleted: false,
        createdAt: at,
      };
      db.wardens.push(warden);
      writeAudit(
        db,
        actor,
        "warden.generate",
        "warden",
        warden.id,
        `Warden generated: ${fullName} (${warden.employeeId}) for ${hostel.name}`,
        at,
        { profileId: newProfileId, hostelIds: warden.hostelIds, email },
      );
      return db;
    }

    // ───────────────────────── Canteen module ─────────────────────────

    case "canteen.placeOrder": {
      const actor = requireActor(db, profileId);
      if (!can(actor, "canteen.order")) {
        throw new DomainError("FORBIDDEN", "You cannot place canteen orders.");
      }
      const input = parseOrThrow(canteenPlaceOrderSchema, command.input);
      const seen = new Set<string>();
      const lines: CanteenOrder["lines"] = [];
      for (const line of input.items) {
        if (seen.has(line.menuItemId)) {
          throw new DomainError("VALIDATION", "Each menu item can appear only once per order.", "items");
        }
        seen.add(line.menuItemId);
        const item = db.canteenMenu.find((m) => m.id === line.menuItemId);
        if (!item) {
          throw new DomainError("VALIDATION", "One of the selected items is no longer on the menu.", "items");
        }
        if (!item.available) {
          throw new DomainError("VALIDATION", `${item.name} is currently unavailable.`, "items");
        }
        lines.push({ menuItemId: item.id, name: item.name, price: item.price, quantity: line.quantity });
      }
      const total = lines.reduce((sum, l) => sum + l.price * l.quantity, 0);
      const order: CanteenOrder = {
        id: newId("ord"),
        code: nextOrderCode("CQ", db.canteenOrders.map((o) => o.code)),
        orderedBy: actor.profileId,
        hostelId: actorHostelId(db, actor),
        lines,
        total,
        status: "placed",
        note: input.note,
        createdAt: at,
        updatedAt: at,
        statusUpdatedBy: null,
      };
      db.canteenOrders.push(order);
      writeAudit(
        db,
        actor,
        "canteen.order.place",
        "canteen_order",
        order.id,
        `Canteen order ${order.code} placed by ${actor.fullName} (₹${total})`,
        at,
        { code: order.code, total, lines: lines.length, hostelId: order.hostelId },
      );
      return db;
    }

    case "canteen.updateOrderStatus": {
      const actor = requireActor(db, profileId);
      const order = db.canteenOrders.find((o) => o.id === command.orderId);
      if (!order) throw new DomainError("NOT_FOUND", "Canteen order not found.");
      const from = order.status;
      const target = command.status;
      if (target === "cancelled") {
        const isOrderOwner = order.orderedBy === actor.profileId;
        if (!can(actor, "canteen.manage") && !isOrderOwner) {
          throw new DomainError("FORBIDDEN", "You cannot cancel this order.");
        }
        if (!canCancelCanteenOrder(order.status)) {
          throw new DomainError("INVALID_TRANSITION", `This order cannot be cancelled while it is ${order.status}.`);
        }
      } else {
        if (!can(actor, "canteen.manage")) {
          throw new DomainError("FORBIDDEN", "Only the owner or an assistant monitor can update canteen orders.");
        }
        if (nextCanteenStatus(order.status) !== target) {
          throw new DomainError("INVALID_TRANSITION", `An order cannot move from ${order.status} to ${target}.`);
        }
      }
      order.status = target;
      order.updatedAt = at;
      order.statusUpdatedBy = actor.profileId;
      writeAudit(
        db,
        actor,
        "canteen.order_status",
        "canteen_order",
        order.id,
        `Canteen order ${order.code}: ${from} → ${target}`,
        at,
        { orderId: order.id, code: order.code, from, to: target },
      );
      return db;
    }

    case "canteen.saveMenuItem": {
      const actor = requireManager(db, profileId, "canteen.manage");
      const input = parseOrThrow(canteenMenuItemSchema, command.input);
      if (input.menuItemId) {
        const item = db.canteenMenu.find((m) => m.id === input.menuItemId);
        if (!item) throw new DomainError("NOT_FOUND", "Menu item not found.");
        item.name = input.name;
        item.category = input.category as CanteenCategory;
        item.price = input.price;
        item.vegetarian = input.vegetarian;
        item.updatedAt = at;
        writeAudit(
          db,
          actor,
          "canteen.menu.update",
          "canteen_menu_item",
          item.id,
          `Menu item updated: ${item.name} (₹${item.price})`,
          at,
          { category: item.category, price: item.price, vegetarian: item.vegetarian },
        );
        return db;
      }
      const item: CanteenMenuItem = {
        id: newId("menu"),
        name: input.name,
        category: input.category as CanteenCategory,
        price: input.price,
        vegetarian: input.vegetarian,
        available: true,
        createdAt: at,
        updatedAt: at,
      };
      db.canteenMenu.push(item);
      writeAudit(
        db,
        actor,
        "canteen.menu.create",
        "canteen_menu_item",
        item.id,
        `Menu item added: ${item.name} (₹${item.price})`,
        at,
        { category: item.category, price: item.price, vegetarian: item.vegetarian },
      );
      return db;
    }

    case "canteen.setMenuItemAvailability": {
      const actor = requireManager(db, profileId, "canteen.manage");
      const item = db.canteenMenu.find((m) => m.id === command.menuItemId);
      if (!item) throw new DomainError("NOT_FOUND", "Menu item not found.");
      item.available = command.available;
      item.updatedAt = at;
      writeAudit(
        db,
        actor,
        "canteen.menu.availability",
        "canteen_menu_item",
        item.id,
        `${item.name} marked ${item.available ? "available" : "unavailable"}`,
        at,
        { available: item.available },
      );
      return db;
    }

    // ───────────────────────── Print / Xerox module ─────────────────────────

    case "print.submitJob": {
      const actor = requireActor(db, profileId);
      if (!can(actor, "print.submit")) {
        throw new DomainError("FORBIDDEN", "You cannot submit print jobs.");
      }
      const input = parseOrThrow(printSubmitSchema, command.input);
      const unitPrice = printUnitPrice(input.colorMode);
      const total = printTotal(input.pages, input.copies, input.colorMode);
      const job: PrintJob = {
        id: newId("job"),
        code: nextOrderCode("PR", db.printJobs.map((j) => j.code)),
        submittedBy: actor.profileId,
        hostelId: actorHostelId(db, actor),
        fileName: input.fileName,
        pages: input.pages,
        copies: input.copies,
        colorMode: input.colorMode,
        sides: input.sides,
        notes: input.notes,
        unitPrice,
        total,
        status: "submitted",
        createdAt: at,
        updatedAt: at,
        statusUpdatedBy: null,
      };
      db.printJobs.push(job);
      writeAudit(
        db,
        actor,
        "print.job.submit",
        "print_job",
        job.id,
        `Print job ${job.code} submitted by ${actor.fullName} (${job.pages}p × ${job.copies}, ₹${total})`,
        at,
        { code: job.code, total, pages: job.pages, copies: job.copies, hostelId: job.hostelId },
      );
      return db;
    }

    case "print.updateJobStatus": {
      const actor = requireActor(db, profileId);
      const job = db.printJobs.find((j) => j.id === command.jobId);
      if (!job) throw new DomainError("NOT_FOUND", "Print job not found.");
      const from = job.status;
      const target = command.status;
      if (target === "cancelled") {
        const isOwner = job.submittedBy === actor.profileId;
        if (!can(actor, "print.manage") && !isOwner) {
          throw new DomainError("FORBIDDEN", "You cannot cancel this print job.");
        }
        if (!canCancelPrintJob(job.status)) {
          throw new DomainError("INVALID_TRANSITION", `This print job cannot be cancelled while it is ${job.status}.`);
        }
      } else {
        if (!can(actor, "print.manage")) {
          throw new DomainError("FORBIDDEN", "Only the owner or an assistant monitor can update print jobs.");
        }
        if (nextPrintStatus(job.status) !== target) {
          throw new DomainError("INVALID_TRANSITION", `A print job cannot move from ${job.status} to ${target}.`);
        }
      }
      job.status = target;
      job.updatedAt = at;
      job.statusUpdatedBy = actor.profileId;
      writeAudit(
        db,
        actor,
        "print.job.status",
        "print_job",
        job.id,
        `Print job ${job.code}: ${from} → ${target}`,
        at,
        { jobId: job.id, code: job.code, from, to: target },
      );
      return db;
    }

    default: {
      const exhaustive: never = command;
      throw new DomainError("INTERNAL", `Unknown command: ${JSON.stringify(exhaustive)}`);
    }
  }
}

/**
 * Convenience helper: run the idempotent system sweep (overdue flags,
 * expected-return reminders, emergency escalations) on a snapshot.
 */
export function withOverdueSweep(db: DemoDb, now: Date = new Date()): DemoDb {
  const leadMs = db.settings.returnReminderLeadMinutes * 60000;
  const escalationMs = db.settings.emergencyEscalationMinutes * 60000;
  const hasOverdue = db.requests.some(
    (r) => r.state === "EXIT_VERIFIED" && new Date(r.expectedReturnAt).getTime() < now.getTime(),
  );
  const hasReminder = db.requests.some((r) => {
    if (r.state !== "EXIT_VERIFIED") return false;
    const until = new Date(r.expectedReturnAt).getTime() - now.getTime();
    if (until <= 0 || until > leadMs) return false;
    return !db.notifications.some((n) => n.type === "return_reminder" && n.requestId === r.id);
  });
  const hasEscalation = db.emergencyEvents.some(
    (e) =>
      e.status === "open" &&
      !e.escalatedAt &&
      now.getTime() - new Date(e.createdAt).getTime() >= escalationMs,
  );
  if (!hasOverdue && !hasReminder && !hasEscalation) return db;
  return applyCommand(db, null, { type: "system.sweepOverdue" }, now);
}
