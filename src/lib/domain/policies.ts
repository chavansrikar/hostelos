import { DomainError } from "./errors";
import type { DemoDb, EmergencyStatus, EntityStatus, Role } from "./types";
import type { ExitRequestState } from "./workflow";

/** Minimal actor context used by the policy engine (built from the DB snapshot). */
export interface Actor {
  profileId: string;
  role: Role;
  status: EntityStatus;
  fullName: string;
  studentId?: string;
  wardenId?: string;
  wardenStatus?: EntityStatus;
  wardenHostelIds?: string[];
}

export type PolicyAction =
  | "request.create"
  | "request.read"
  | "request.cancel"
  | "request.resubmit"
  | "request.decide"
  | "request.confirm_return"
  | "movement.verify_exit"
  | "movement.verify_return"
  | "movement.read"
  | "student.read"
  | "guardian.read"
  | "report.read"
  | "correction.request"
  | "correction.review"
  | "audit.read"
  | "hostel.manage"
  | "student.manage"
  | "warden.manage"
  | "staff.manage"
  | "monitor.manage"
  | "canteen.manage"
  | "print.manage"
  | "canteen.order"
  | "print.submit"
  | "settings.manage"
  | "announcement.create"
  | "emergency.report"
  | "emergency.read"
  | "emergency.acknowledge"
  | "emergency.resolve";

export interface ResourceScope {
  hostelId?: string;
  studentId?: string;
  studentHostelId?: string;
  requestHostelId?: string;
  requestStudentId?: string;
  requestState?: ExitRequestState;
  correctionRequestedBy?: string;
  emergencyHostelId?: string;
  emergencyStudentId?: string;
  emergencyStatus?: EmergencyStatus;
}

export function isActive(actor: Actor | null | undefined): actor is Actor {
  return !!actor && actor.status === "active";
}

export function isAssignedWarden(actor: Actor | null | undefined, hostelId?: string): boolean {
  if (!isActive(actor) || actor.role !== "warden" || actor.wardenStatus !== "active") return false;
  if (!hostelId) return false;
  return (actor.wardenHostelIds ?? []).includes(hostelId);
}

export function isOwnerStudent(actor: Actor | null | undefined, studentId?: string): boolean {
  return (
    isActive(actor) &&
    actor.role === "student" &&
    !!studentId &&
    !!actor.studentId &&
    actor.studentId === studentId
  );
}

/** Owner-only actions. */
const OWNER_ACTIONS: PolicyAction[] = [
  "student.manage",
  "monitor.manage",
  "settings.manage",
  "correction.review",
];

/** Actions shared by the institution owner and the assistant monitor (semi-admin). */
const MANAGER_ACTIONS: PolicyAction[] = [
  "hostel.manage",
  "warden.manage",
  "staff.manage",
  "canteen.manage",
  "print.manage",
];

/** Assistant monitor (semi-admin): full cross-hostel oversight plus hostel/warden/staff/module operations. */
export function isManager(actor: Actor | null | undefined): boolean {
  return isActive(actor) && (actor.role === "super_admin" || actor.role === "monitor");
}

/** Owner + assistant monitor can read every hostel. */
function isOversightReader(actor: Actor): boolean {
  return actor.role === "super_admin" || actor.role === "monitor";
}

/**
 * Single authorization truth for the demo backend and UI affordances.
 * Mirrors RLS + RPC checks in db/migrations (see docs/AUTHORIZATION_MATRIX.md).
 */
export function can(
  actor: Actor | null | undefined,
  action: PolicyAction,
  scope: ResourceScope = {},
): boolean {
  if (!isActive(actor)) return false;

  if (OWNER_ACTIONS.includes(action)) {
    return actor.role === "super_admin";
  }

  if (MANAGER_ACTIONS.includes(action)) {
    return isManager(actor);
  }

  switch (action) {
    case "canteen.order":
    case "print.submit":
      return true; // any active signed-in user

    case "request.create":
      return actor.role === "student" && !!actor.studentId;

    case "audit.read":
      return isOversightReader(actor);

    case "request.read":
      if (isOversightReader(actor)) return true;
      if (actor.role === "warden") return isAssignedWarden(actor, scope.requestHostelId);
      return isOwnerStudent(actor, scope.requestStudentId);

    case "request.cancel":
      return (
        isOwnerStudent(actor, scope.requestStudentId) &&
        !!scope.requestState &&
        ["DRAFT", "PENDING", "NEEDS_CLARIFICATION", "APPROVED"].includes(scope.requestState)
      );

    case "request.resubmit":
      return (
        isOwnerStudent(actor, scope.requestStudentId) &&
        scope.requestState === "NEEDS_CLARIFICATION"
      );

    case "request.decide":
      if (actor.role !== "warden" || !isAssignedWarden(actor, scope.requestHostelId)) return false;
      return scope.requestState === undefined || scope.requestState === "PENDING";

    case "request.confirm_return":
      return (
        isOwnerStudent(actor, scope.requestStudentId) &&
        !!scope.requestState &&
        ["EXIT_VERIFIED", "OVERDUE"].includes(scope.requestState)
      );

    case "movement.verify_exit":
      return (
        isAssignedWarden(actor, scope.requestHostelId) &&
        (scope.requestState === undefined || scope.requestState === "APPROVED")
      );

    case "movement.verify_return":
      return (
        isAssignedWarden(actor, scope.requestHostelId) &&
        (scope.requestState === undefined ||
          ["RETURN_PENDING", "EXIT_VERIFIED", "OVERDUE"].includes(scope.requestState))
      );

    case "movement.read":
      if (isOversightReader(actor)) return true;
      if (actor.role === "warden") return isAssignedWarden(actor, scope.hostelId);
      return isOwnerStudent(actor, scope.studentId);

    case "student.read":
      if (isOversightReader(actor)) return true;
      if (actor.role === "warden") return isAssignedWarden(actor, scope.studentHostelId);
      return isOwnerStudent(actor, scope.studentId);

    case "guardian.read":
      return isOversightReader(actor) || isOwnerStudent(actor, scope.studentId);

    case "report.read":
      if (isOversightReader(actor)) return true;
      if (actor.role === "warden") {
        return scope.hostelId ? isAssignedWarden(actor, scope.hostelId) : true;
      }
      return false;

    case "correction.request":
      if (actor.role === "super_admin") return true;
      if (actor.role === "warden") return isAssignedWarden(actor, scope.requestHostelId);
      return (
        isOwnerStudent(actor, scope.requestStudentId) &&
        scope.requestState !== undefined // state not restricted; student can flag any own record
      );

    case "announcement.create":
      if (actor.role === "super_admin") return true;
      if (actor.role === "warden") {
        return scope.hostelId ? isAssignedWarden(actor, scope.hostelId) : false;
      }
      return false;

    case "emergency.report":
      // Any active student with a student record can report an emergency.
      return actor.role === "student" && !!actor.studentId;

    case "emergency.read":
      if (isOversightReader(actor)) return true;
      if (actor.role === "warden") return isAssignedWarden(actor, scope.emergencyHostelId);
      return isOwnerStudent(actor, scope.emergencyStudentId);

    case "emergency.acknowledge":
      // Status transitions (e.g. already acknowledged) are enforced in the command
      // layer as INVALID_TRANSITION; this policy only decides role + hostel scope.
      return isAssignedWarden(actor, scope.emergencyHostelId);

    case "emergency.resolve":
      if (actor.role === "super_admin") return true;
      return isAssignedWarden(actor, scope.emergencyHostelId);

    default:
      return false;
  }
}

export function assertCan(
  actor: Actor | null | undefined,
  action: PolicyAction,
  scope: ResourceScope = {},
): void {
  if (!actor) throw new DomainError("NOT_AUTHENTICATED", "Please sign in to continue.");
  if (!can(actor, action, scope)) {
    throw new DomainError("FORBIDDEN", "You do not have permission to perform this action.");
  }
}

/** Builds the actor context for a profile id from the data snapshot. */
export function buildActor(db: DemoDb, profileId: string): Actor | null {
  const profile = db.profiles.find((p) => p.id === profileId);
  if (!profile) return null;
  const actor: Actor = {
    profileId: profile.id,
    role: profile.role,
    status: profile.status,
    fullName: profile.fullName,
  };
  if (profile.role === "student") {
    const student = db.students.find((s) => s.profileId === profile.id);
    if (student) actor.studentId = student.id;
  }
  if (profile.role === "warden") {
    const warden = db.wardens.find((w) => w.profileId === profile.id);
    if (warden) {
      actor.wardenId = warden.id;
      actor.wardenStatus = warden.status;
      actor.wardenHostelIds = warden.hostelIds;
    }
  }
  return actor;
}
