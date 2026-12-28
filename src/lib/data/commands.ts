import { z } from "zod";
import { DomainError } from "@/lib/domain/errors";
import { newId } from "@/lib/domain/ids";
import {
  buildActor,
  can,
  isActive,
  isAssignedWarden,
  type Actor,
} from "@/lib/domain/policies";
import {
  correctionPatchSchema,
  correctionRequestSchema,
  draftInputSchema,
  hostelCreateSchema,
  hostelPatchSchema,
  parseOrThrow,
  preferencesPatchSchema,
  settingsPatchSchema,
  studentCreateSchema,
  validateExitRequest,
  wardenCreateSchema,
  type DraftInput,
  type ExitRequestInput,
} from "@/lib/domain/validation";
import {
  ACTIVE_STATES,
  canTransition,
  type WorkflowAction,
} from "@/lib/domain/workflow";
import type {
  AppNotification,
  AuditLog,
  CorrectionPatch,
  DemoDb,
  ExitRequest,
  MovementEvent,
  NotificationType,
  Settings,
  UserPreferences,
} from "@/lib/domain/types";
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
  | { type: "movement.confirmReturn"; requestId: string; expectedVersion: number }
  | { type: "movement.verifyReturn"; requestId: string; expectedVersion: number }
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
  | { type: "notification.markRead"; notificationId: string }
  | { type: "notification.markAllRead" }
  | { type: "preferences.update"; patch: Partial<UserPreferences> }
  | { type: "emergency.report"; note?: string }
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
  return db.requests.find((r) => r.studentId === studentId && ACTIVE.includes(r.state));
}

function applyRequestFields(req: ExitRequest, data: ExitRequestInput): void {
  req.destination = data.destination;
  req.reasonCategory = data.reasonCategory as ExitRequest["reasonCategory"];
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
        if (input.destination !== undefined) existingDraft.destination = input.destination;
        if (input.reasonCategory !== undefined) {
          existingDraft.reasonCategory = input.reasonCategory as ExitRequest["reasonCategory"];
        }
        if (input.reasonText !== undefined) existingDraft.reasonText = input.reasonText;
        if (input.expectedReturnAt !== undefined) existingDraft.expectedReturnAt = input.expectedReturnAt;
        if (input.notes !== undefined) existingDraft.notes = input.notes;
        if (input.hasPhotoEvidence !== undefined) existingDraft.hasPhotoEvidence = input.hasPhotoEvidence;
        if (input.isEmergency !== undefined) existingDraft.isEmergency = input.isEmergency;
        bump(existingDraft, at);
        writeAudit(db, actor, "request.save_draft", "exit_request", existingDraft.id, `${actor.fullName} updated a draft exit request`, at, { hostelId: existingDraft.hostelId });
        return db;
      }
      const req: ExitRequest = {
        id: newId("req"),
        studentId: actor.studentId,
        hostelId: student.hostelId,
        destination: input.destination ?? "",
        reasonCategory: (input.reasonCategory as ExitRequest["reasonCategory"]) ?? "other",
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
      db.requests.push(req);
      writeAudit(db, actor, "request.save_draft", "exit_request", req.id, `${actor.fullName} saved a draft exit request`, at, { hostelId: req.hostelId });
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
      if (existingDraft) {
        req = existingDraft;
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
          reasonText: data.reasonText,
          expectedReturnAt: data.expectedReturnAt,
          notes: data.notes ?? "",
          hasPhotoEvidence: data.hasPhotoEvidence ?? false,
          isEmergency: data.isEmergency ?? false,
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
        db.requests.push(req);
      }
      writeAudit(db, actor, "request.submit", "exit_request", req.id, `${actor.fullName} submitted an exit request to ${req.destination}`, at, {
        category: req.reasonCategory,
        hostelId: req.hostelId,
        emergency: req.isEmergency,
      });
      notifyWardens(
        db,
        req.hostelId,
        "request_submitted",
        `New exit request: ${actor.fullName}`,
        `${req.reasonCategory} · ${req.destination}`,
        at,
        { link: "/warden/going-out", requestId: req.id },
      );
      if (req.isEmergency) {
        notifyWardens(
          db,
          req.hostelId,
          "emergency",
          `Emergency exit request: ${actor.fullName}`,
          req.reasonText,
          at,
          { link: "/warden/going-out", requestId: req.id },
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
      applyRequestFields(req, data);
      req.state = "PENDING";
      req.submittedAt = at;
      bump(req, at);
      writeAudit(db, actor, "request.resubmit", "exit_request", req.id, `${actor.fullName} answered the warden and resubmitted the request`, at, { hostelId: req.hostelId });
      notifyWardens(
        db,
        req.hostelId,
        "request_resubmitted",
        `${actor.fullName} resubmitted a request`,
        `${req.reasonCategory} · ${req.destination}`,
        at,
        { link: "/warden/going-out", requestId: req.id },
      );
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
      const student = studentOf(db, req.studentId);
      if (action === "approve") {
        req.state = "APPROVED";
        req.decidedAt = at;
        req.decidedBy = actor.profileId;
        req.decisionNote = (command as { note?: string }).note?.trim() || null;
        bump(req, at);
        writeAudit(db, actor, "request.approve", "exit_request", req.id, `${actor.fullName} approved ${studentName(db, req.studentId)}'s request`, at, { hostelId: req.hostelId });
        writeNotification(
          db,
          student.profileId,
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
        writeNotification(
          db,
          student.profileId,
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
        writeNotification(
          db,
          student.profileId,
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
      const student = studentOf(db, req.studentId);
      req.state = "EXIT_VERIFIED";
      req.exitedAt = at;
      req.exitedVerifiedBy = actor.profileId;
      bump(req, at);
      writeEvent(db, req, "EXIT_VERIFIED", actor, at, null, { source: "warden-gate" });
      writeAudit(db, actor, "movement.verify_exit", "exit_request", req.id, `${actor.fullName} confirmed ${studentName(db, req.studentId)} went outside`, at, { hostelId: req.hostelId });
      writeNotification(
        db,
        student.profileId,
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
      const wasLate = req.state === "OVERDUE" || req.overdueFlaggedAt !== null;
      req.state = "RETURN_PENDING";
      req.returnConfirmedAt = at;
      bump(req, at);
      writeEvent(db, req, "RETURN_CONFIRMED", actor, at, null, {
        lateReturn: wasLate,
        source: "student-app",
      });
      writeAudit(db, actor, "request.confirm_return", "exit_request", req.id, `${actor.fullName} confirmed they have returned`, at, { hostelId: req.hostelId, lateReturn: wasLate });
      notifyWardens(
        db,
        req.hostelId,
        "return_confirmed",
        `${actor.fullName} says they have returned`,
        "Please confirm the return at the gate.",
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
      const prevState = req.state;
      const returnedMs = req.exitedAt ? Math.max(now.getTime(), new Date(req.exitedAt).getTime()) : now.getTime();
      const returnedIso = new Date(returnedMs).toISOString();
      const late = prevState === "OVERDUE" || req.overdueFlaggedAt !== null || returnedMs > new Date(req.expectedReturnAt).getTime();
      const early = returnedMs < new Date(req.expectedReturnAt).getTime();
      req.state = "RETURNED";
      req.returnedAt = returnedIso;
      req.returnVerifiedBy = actor.profileId;
      bump(req, at);
      writeEvent(db, req, "RETURN_VERIFIED", actor, at, null, {
        earlyReturn: early,
        lateReturn: late,
        source: "warden-gate",
      });
      writeAudit(db, actor, "movement.verify_return", "exit_request", req.id, `${actor.fullName} confirmed ${studentName(db, req.studentId)} returned`, at, { hostelId: req.hostelId, lateReturn: late });
      writeNotification(
        db,
        studentOf(db, req.studentId).profileId,
        "return_verified",
        "Return verified",
        "Your warden confirmed your return. Movement closed.",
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
      writeNotification(
        db,
        correction.requestedBy,
        "correction",
        command.approve ? "Correction approved" : "Correction rejected",
        `${studentName(db, req.studentId)} · ${note ?? (command.approve ? "The corrected values are now shown as an audited overlay." : "No changes were applied.")}`,
        at,
        { link: actor.role === "super_admin" ? "/owner/corrections" : `/student/requests/${req.id}`, hostelId: req.hostelId, requestId: req.id },
      );
      return db;
    }

    case "emergency.report": {
      const actor = requireActor(db, profileId);
      if (actor.role !== "student" || !actor.studentId) {
        throw new DomainError("FORBIDDEN", "Only students can raise an emergency report.");
      }
      const note = (command.note ?? "").trim().slice(0, 500);
      const student = studentOf(db, actor.studentId);
      notifyWardens(
        db,
        student.hostelId,
        "emergency",
        `Emergency help requested: ${actor.fullName}`,
        note || "The student requested emergency help. Please contact them immediately.",
        at,
        { link: "/warden/coming-back" },
      );
      for (const ownerId of ownerProfileIds(db)) {
        writeNotification(
          db,
          ownerId,
          "emergency",
          `Emergency report: ${actor.fullName}`,
          `${db.hostels.find((h) => h.id === student.hostelId)?.name ?? "Hostel"} · ${note || "Student requested help"}`,
          at,
          { link: "/owner/movement", hostelId: student.hostelId },
        );
      }
      writeAudit(db, actor, "emergency.report", "student", student.id, `${actor.fullName} raised an emergency help report`, at, {
        hostelId: student.hostelId,
        note: note || null,
      });
      return db;
    }

    // ───────────────────────────── Admin ─────────────────────────────

    case "admin.createHostel": {
      const actor = requireOwner(db, profileId);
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
      const actor = requireOwner(db, profileId);
      const hostel = db.hostels.find((h) => h.id === command.hostelId);
      if (!hostel) throw new DomainError("NOT_FOUND", "Hostel not found.");
      const patch = parseOrThrow(hostelPatchSchema, command.patch);
      if (patch.code && db.hostels.some((h) => h.id !== hostel.id && h.code.toLowerCase() === patch.code!.toLowerCase())) {
        throw new DomainError("VALIDATION", "A hostel with this code already exists.", "code");
      }
      if (patch.name !== undefined) hostel.name = patch.name;
      if (patch.code !== undefined) hostel.code = patch.code.toUpperCase();
      if (patch.type !== undefined) hostel.type = patch.type;
      if (patch.capacity !== undefined) hostel.capacity = patch.capacity;
      if (patch.address !== undefined) hostel.address = patch.address;
      if (patch.status !== undefined) hostel.status = patch.status;
      writeAudit(db, actor, "hostel.update", "hostel", hostel.id, `Hostel updated: ${hostel.name} (${hostel.code})`, at, {
        fields: Object.keys(patch),
      });
      return db;
    }

    case "admin.archiveHostel": {
      const actor = requireOwner(db, profileId);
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
      const actor = requireOwner(db, profileId);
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
      const actor = requireOwner(db, profileId);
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
      writeAudit(db, actor, "warden.update", "warden", warden.id, `Warden updated: ${profile?.fullName ?? warden.employeeId}`, at, {
        fields: Object.keys(patch),
        status: warden.status,
        hostelIds: warden.hostelIds,
      });
      return db;
    }

    case "admin.setWardenHostels": {
      const actor = requireOwner(db, profileId);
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
      const actor = requireOwner(db, profileId);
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

    default: {
      const exhaustive: never = command;
      throw new DomainError("INTERNAL", `Unknown command: ${JSON.stringify(exhaustive)}`);
    }
  }
}

/** Convenience helper: run an idempotent overdue sweep on a snapshot. */
export function withOverdueSweep(db: DemoDb, now: Date = new Date()): DemoDb {
  const hasEligible = db.requests.some(
    (r) => r.state === "EXIT_VERIFIED" && new Date(r.expectedReturnAt).getTime() < now.getTime(),
  );
  if (!hasEligible) return db;
  return applyCommand(db, null, { type: "system.sweepOverdue" }, now);
}
