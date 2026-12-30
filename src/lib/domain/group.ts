import { DomainError } from "./errors";
import type { DemoDb, ExitRequest, RequestParticipant, Room, Student } from "./types";
import { isActiveState } from "./workflow";

/** A group exit request can contain at most 6 students (lead + 5 companions). */
export const MAX_GROUP_COMPANIONS = 5;
export const MAX_GROUP_SIZE = 6;

export interface GroupMate {
  id: string;
  fullName: string;
  rollNo: string;
  roomNumber: string;
}

function roomNumberOf(db: DemoDb, student: Student | null): string {
  if (!student?.roomId) return "";
  const room: Room | undefined = db.rooms.find((r) => r.id === student.roomId);
  return room?.number ?? "";
}

export function participantFromStudent(db: DemoDb, studentId: string, isLead: boolean): RequestParticipant | null {
  const student = db.students.find((s) => s.id === studentId);
  if (!student) return null;
  const profile = db.profiles.find((p) => p.id === student.profileId);
  return {
    studentId: student.id,
    fullName: profile?.fullName ?? "Student",
    rollNo: student.rollNo,
    roomNumber: roomNumberOf(db, student),
    isLead,
  };
}

/**
 * Resolves the participants of a request with fresh names/rooms from the
 * snapshot. Legacy requests without `participants` fall back to the lead only.
 * The lead is always first and duplicate entries are removed.
 */
export function resolveParticipants(db: DemoDb, req: ExitRequest): RequestParticipant[] {
  const stored = Array.isArray(req.participants) ? req.participants : [];
  const seen = new Set<string>();
  const result: RequestParticipant[] = [];

  const push = (entry: RequestParticipant) => {
    if (seen.has(entry.studentId)) return;
    seen.add(entry.studentId);
    const fresh = participantFromStudent(db, entry.studentId, entry.isLead);
    result.push(fresh ? { ...fresh, isLead: entry.isLead } : entry);
  };

  const storedLead = stored.find((p) => p.isLead || p.studentId === req.studentId);
  const leadFallback = participantFromStudent(db, req.studentId, true) ?? {
    studentId: req.studentId,
    fullName: storedLead?.fullName ?? "Student",
    rollNo: storedLead?.rollNo ?? "—",
    roomNumber: storedLead?.roomNumber ?? "",
    isLead: true,
  };
  push({ ...(storedLead ?? leadFallback), studentId: req.studentId, isLead: true });
  for (const entry of stored) {
    if (entry.studentId === req.studentId) continue;
    push({ ...entry, isLead: false });
  }
  return result;
}

/** True when the student is the lead or a companion on the request (raw membership). */
export function requestHasStudent(req: ExitRequest, studentId: string): boolean {
  if (req.studentId === studentId) return true;
  return (req.participants ?? []).some((p) => p.studentId === studentId);
}

/** True when the student is a companion (member) rather than the lead. */
export function isCompanionOnRequest(req: ExitRequest, studentId: string): boolean {
  return req.studentId !== studentId && (req.participants ?? []).some((p) => p.studentId === studentId);
}

/**
 * Mirrors `private.student_has_active_participation` in SQL: checks both lead
 * and membership rows against any active request (not RETURNED/REJECTED/CANCELLED).
 */
export function studentHasActiveParticipation(
  db: DemoDb,
  studentId: string,
  excludeRequestId?: string | null,
): boolean {
  return db.requests.some(
    (r) =>
      isActiveState(r.state) &&
      r.id !== excludeRequestId &&
      (r.studentId === studentId || (r.participants ?? []).some((p) => p.studentId === studentId)),
  );
}

/**
 * Mirrors `private.validate_group_member_ids`: active same-hostel companions,
 * no duplicates, max 5, lead excluded, no other active participation.
 * Returns the de-duplicated companion ids in selection order.
 */
export function validateGroupMemberIds(
  db: DemoDb,
  leadStudentId: string,
  requestId: string | null | undefined,
  memberIds: string[] | null | undefined,
): string[] {
  const raw = memberIds ?? [];
  if (raw.length === 0) return [];
  const ids: string[] = [];
  for (const id of raw) {
    if (typeof id !== "string" || !id) {
      throw new DomainError("VALIDATION", "Companion selection is invalid.", "memberIds");
    }
    if (!ids.includes(id)) ids.push(id);
  }
  if (ids.length > MAX_GROUP_COMPANIONS) {
    throw new DomainError(
      "VALIDATION",
      "A group can have at most 6 students including the lead.",
      "memberIds",
    );
  }
  if (ids.includes(leadStudentId)) {
    throw new DomainError(
      "VALIDATION",
      "The lead cannot be listed as a companion.",
      "memberIds",
    );
  }
  const lead = db.students.find((s) => s.id === leadStudentId);
  const leadProfile = lead ? db.profiles.find((p) => p.id === lead.profileId) : null;
  if (!lead || lead.status !== "active" || leadProfile?.status !== "active") {
    throw new DomainError("FORBIDDEN", "Only active students can add group members.");
  }
  for (const id of ids) {
    const student = db.students.find((s) => s.id === id);
    const profile = student ? db.profiles.find((p) => p.id === student.profileId) : null;
    if (!student || student.status !== "active" || profile?.status !== "active") {
      throw new DomainError("VALIDATION", "Companions must be active students.", "memberIds");
    }
    if (student.hostelId !== lead.hostelId) {
      throw new DomainError(
        "VALIDATION",
        "Companions must belong to the same hostel.",
        "memberIds",
      );
    }
    if (studentHasActiveParticipation(db, id, requestId)) {
      throw new DomainError(
        "VALIDATION",
        "One of the selected companions already has an active exit request.",
        "memberIds",
      );
    }
  }
  return ids;
}

/**
 * Mirrors `public.search_exit_request_mates`: same-hostel active students with
 * no active request, excluding the caller, matched by name / roll / room.
 */
export function searchMates(db: DemoDb, studentId: string, query: string): GroupMate[] {
  const me = db.students.find((s) => s.id === studentId);
  const myProfile = me ? db.profiles.find((p) => p.id === me.profileId) : null;
  if (!me || me.status !== "active" || myProfile?.status !== "active") return [];
  const q = query.trim().toLowerCase().slice(0, 100);
  const result: GroupMate[] = [];
  for (const student of db.students) {
    if (student.id === me.id) continue;
    if (student.status !== "active" || student.hostelId !== me.hostelId) continue;
    const profile = db.profiles.find((p) => p.id === student.profileId);
    if (!profile || profile.status !== "active") continue;
    if (studentHasActiveParticipation(db, student.id, null)) continue;
    const roomNumber = roomNumberOf(db, student);
    if (q) {
      const hay = `${profile.fullName} ${student.rollNo} ${roomNumber}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }
    result.push({ id: student.id, fullName: profile.fullName, rollNo: student.rollNo, roomNumber });
  }
  result.sort(
    (a, b) => a.fullName.localeCompare(b.fullName) || a.rollNo.localeCompare(b.rollNo) || a.id.localeCompare(b.id),
  );
  return result.slice(0, 20);
}
