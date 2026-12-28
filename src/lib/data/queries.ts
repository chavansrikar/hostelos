import type {
  AppNotification,
  CorrectionRequest,
  DemoDb,
  ExitRequest,
  Hostel,
  MovementEvent,
  Profile,
  Room,
  Student,
  Warden,
} from "@/lib/domain/types";
import { isOutsideState } from "@/lib/domain/workflow";

export interface RequestView {
  request: ExitRequest;
  student: Student | null;
  profile: Profile | null;
  hostel: Hostel | null;
  room: Room | null;
  studentName: string;
  rollNo: string;
  roomNumber: string;
  hostelName: string;
}

export function profileName(db: DemoDb, profileId: string | null | undefined): string {
  if (!profileId) return "—";
  return db.profiles.find((p) => p.id === profileId)?.fullName ?? "Unknown user";
}

export function profileById(db: DemoDb, profileId: string | null | undefined): Profile | null {
  if (!profileId) return null;
  return db.profiles.find((p) => p.id === profileId) ?? null;
}

export function studentByProfileId(db: DemoDb, profileId: string | null | undefined): Student | null {
  if (!profileId) return null;
  return db.students.find((s) => s.profileId === profileId) ?? null;
}

export function wardenByProfileId(db: DemoDb, profileId: string | null | undefined): Warden | null {
  if (!profileId) return null;
  return db.wardens.find((w) => w.profileId === profileId) ?? null;
}

export function occupancyOf(db: DemoDb): { total: number; occupied: number; pct: number } {
  const active = db.students.filter((s) => s.status === "active");
  const roomIds = new Set(active.map((s) => s.roomId).filter(Boolean));
  const total = db.rooms.length;
  return { total, occupied: roomIds.size, pct: total ? Math.round((roomIds.size / total) * 100) : 0 };
}

export function enrichRequest(db: DemoDb, request: ExitRequest): RequestView {
  const student = db.students.find((s) => s.id === request.studentId) ?? null;
  const profile = student ? db.profiles.find((p) => p.id === student.profileId) ?? null : null;
  const hostel = db.hostels.find((h) => h.id === request.hostelId) ?? null;
  const room = student?.roomId ? db.rooms.find((r) => r.id === student.roomId) ?? null : null;
  return {
    request,
    student,
    profile,
    hostel,
    room,
    studentName: profile?.fullName ?? "Student",
    rollNo: student?.rollNo ?? "—",
    roomNumber: room?.number ?? "Unassigned",
    hostelName: hostel?.name ?? "Hostel",
  };
}

export function enrichRequests(db: DemoDb, requests: ExitRequest[]): RequestView[] {
  return requests.map((r) => enrichRequest(db, r));
}

/** Requests visible to a profile id, scoped by role + hostel assignment. */
export function requestsForProfile(db: DemoDb, profileId: string | null): ExitRequest[] {
  if (!profileId) return [];
  const profile = db.profiles.find((p) => p.id === profileId);
  if (!profile || profile.status !== "active") return [];
  if (profile.role === "super_admin") return [...db.requests];
  if (profile.role === "warden") {
    const warden = wardenByProfileId(db, profileId);
    if (!warden || warden.status !== "active") return [];
    const set = new Set(warden.hostelIds);
    return db.requests.filter((r) => set.has(r.hostelId));
  }
  const student = studentByProfileId(db, profileId);
  if (!student) return [];
  return db.requests.filter((r) => r.studentId === student.id);
}

export function requestView(db: DemoDb, requestId: string): RequestView | null {
  const req = db.requests.find((r) => r.id === requestId);
  return req ? enrichRequest(db, req) : null;
}

export function eventsForRequest(db: DemoDb, requestId: string): MovementEvent[] {
  return db.events
    .filter((e) => e.requestId === requestId)
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
}

export function activeRequestOfStudent(db: DemoDb, studentId: string): ExitRequest | null {
  const active = db.requests.filter(
    (r) => r.studentId === studentId && !["RETURNED", "REJECTED", "CANCELLED"].includes(r.state),
  );
  return active.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;
}

export function requestsOfStudent(db: DemoDb, studentId: string): ExitRequest[] {
  return db.requests
    .filter((r) => r.studentId === studentId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function pendingRequests(db: DemoDb, hostelIds?: string[]): RequestView[] {
  const set = hostelIds ? new Set(hostelIds) : null;
  return enrichRequests(
    db,
    db.requests
      .filter((r) => r.state === "PENDING" && (!set || set.has(r.hostelId)))
      .sort((a, b) => {
        if (a.isEmergency !== b.isEmergency) return a.isEmergency ? -1 : 1;
        return (a.submittedAt ?? a.createdAt).localeCompare(b.submittedAt ?? b.createdAt);
      }),
  );
}

export function approvedNotExited(db: DemoDb, hostelIds?: string[]): RequestView[] {
  const set = hostelIds ? new Set(hostelIds) : null;
  return enrichRequests(
    db,
    db.requests
      .filter((r) => r.state === "APPROVED" && (!set || set.has(r.hostelId)))
      .sort((a, b) => (a.decidedAt ?? a.updatedAt).localeCompare(b.decidedAt ?? b.updatedAt)),
  );
}

export function outsideRequests(db: DemoDb, hostelIds?: string[]): RequestView[] {
  const set = hostelIds ? new Set(hostelIds) : null;
  return enrichRequests(
    db,
    db.requests
      .filter((r) => isOutsideState(r.state) && (!set || set.has(r.hostelId)))
      .sort((a, b) => {
        const rank = (s: string) => (s === "OVERDUE" ? 0 : s === "RETURN_PENDING" ? 1 : 2);
        if (rank(a.state) !== rank(b.state)) return rank(a.state) - rank(b.state);
        return a.expectedReturnAt.localeCompare(b.expectedReturnAt);
      }),
  );
}

export function returnConfirmations(db: DemoDb, hostelIds?: string[]): RequestView[] {
  const set = hostelIds ? new Set(hostelIds) : null;
  return enrichRequests(
    db,
    db.requests
      .filter((r) => r.state === "RETURN_PENDING" && (!set || set.has(r.hostelId)))
      .sort((a, b) => (a.returnConfirmedAt ?? a.updatedAt).localeCompare(b.returnConfirmedAt ?? b.updatedAt)),
  );
}

export function overdueRequests(db: DemoDb, hostelIds?: string[]): RequestView[] {
  const set = hostelIds ? new Set(hostelIds) : null;
  return enrichRequests(
    db,
    db.requests
      .filter((r) => r.state === "OVERDUE" && (!set || set.has(r.hostelId)))
      .sort((a, b) => a.expectedReturnAt.localeCompare(b.expectedReturnAt)),
  );
}

export function notificationsForProfile(db: DemoDb, profileId: string | null): AppNotification[] {
  if (!profileId) return [];
  return db.notifications
    .filter((n) => n.recipientProfileId === profileId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function unreadNotificationCount(db: DemoDb, profileId: string | null): number {
  if (!profileId) return 0;
  return db.notifications.filter((n) => n.recipientProfileId === profileId && !n.readAt).length;
}

export function announcementsForProfile(db: DemoDb, profileId: string | null): DemoDb["announcements"] {
  if (!profileId) return [];
  const profile = db.profiles.find((p) => p.id === profileId);
  if (!profile) return [];
  if (profile.role === "super_admin") return db.announcements;
  let hostelIds: string[] = [];
  if (profile.role === "warden") hostelIds = wardenByProfileId(db, profileId)?.hostelIds ?? [];
  else {
    const s = studentByProfileId(db, profileId);
    hostelIds = s ? [s.hostelId] : [];
  }
  const set = new Set(hostelIds);
  return db.announcements
    .filter((a) => a.hostelId === null || set.has(a.hostelId))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));
}

export function correctionsForProfile(db: DemoDb, profileId: string | null): CorrectionRequest[] {
  if (!profileId) return [];
  const profile = db.profiles.find((p) => p.id === profileId);
  if (!profile) return [];
  const sorted = [...db.corrections].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (profile.role === "super_admin") return sorted;
  if (profile.role === "warden") {
    const warden = wardenByProfileId(db, profileId);
    const set = new Set(warden?.hostelIds ?? []);
    const reqIds = new Set(db.requests.filter((r) => set.has(r.hostelId)).map((r) => r.id));
    return sorted.filter((c) => reqIds.has(c.requestId) || c.requestedBy === profileId);
  }
  const student = studentByProfileId(db, profileId);
  const reqIds = new Set(student ? db.requests.filter((r) => r.studentId === student.id).map((r) => r.id) : []);
  return sorted.filter((c) => reqIds.has(c.requestId) || c.requestedBy === profileId);
}

export interface WardenWorkload {
  warden: Warden;
  profile: Profile | null;
  hostelNames: string[];
  pending: number;
  outside: number;
  overdue: number;
  verifiedToday: number;
}

export function wardensWithWorkload(db: DemoDb, now: Date): WardenWorkload[] {
  const tz = db.institution.timezone;
  const dayKey = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return db.wardens.map((warden) => {
    const set = new Set(warden.hostelIds);
    const reqs = db.requests.filter((r) => set.has(r.hostelId));
    const verifiedToday = db.events.filter((e) => {
      if (!set.has(e.hostelId)) return false;
      if (e.type !== "EXIT_VERIFIED" && e.type !== "RETURN_VERIFIED") return false;
      const key = new Intl.DateTimeFormat("en-CA", {
        timeZone: tz,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date(e.occurredAt));
      return key === dayKey;
    }).length;
    return {
      warden,
      profile: db.profiles.find((p) => p.id === warden.profileId) ?? null,
      hostelNames: warden.hostelIds.map((id) => db.hostels.find((h) => h.id === id)?.name ?? id),
      pending: reqs.filter((r) => r.state === "PENDING").length,
      outside: reqs.filter((r) => isOutsideState(r.state)).length,
      overdue: reqs.filter((r) => r.state === "OVERDUE").length,
      verifiedToday,
    };
  });
}

export interface StudentFilters {
  hostelId?: string;
  departmentId?: string;
  year?: number;
  status?: "active" | "inactive";
  query?: string;
  noRoom?: boolean;
}

export interface StudentRow {
  student: Student;
  profile: Profile | null;
  hostel: Hostel | null;
  room: Room | null;
  departmentName: string;
  currentState: string | null;
  activeRequestId: string | null;
}

export function studentsDirectory(db: DemoDb, filters: StudentFilters = {}, hostelScope?: string[]): StudentRow[] {
  const q = filters.query?.trim().toLowerCase() ?? "";
  const scope = hostelScope ? new Set(hostelScope) : null;
  const rows: StudentRow[] = [];
  for (const student of db.students) {
    if (scope && !scope.has(student.hostelId)) continue;
    if (filters.hostelId && student.hostelId !== filters.hostelId) continue;
    if (filters.departmentId && student.departmentId !== filters.departmentId) continue;
    if (filters.year && student.year !== filters.year) continue;
    if (filters.status && student.status !== filters.status) continue;
    if (filters.noRoom && student.roomId) continue;
    const profile = db.profiles.find((p) => p.id === student.profileId) ?? null;
    const room = student.roomId ? db.rooms.find((r) => r.id === student.roomId) ?? null : null;
    if (q) {
      const hay = `${profile?.fullName ?? ""} ${student.rollNo} ${room?.number ?? ""} ${profile?.email ?? ""}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }
    const active = activeRequestOfStudent(db, student.id);
    rows.push({
      student,
      profile,
      hostel: db.hostels.find((h) => h.id === student.hostelId) ?? null,
      room,
      departmentName: db.departments.find((d) => d.id === student.departmentId)?.name ?? "—",
      currentState: active?.state ?? null,
      activeRequestId: active?.id ?? null,
    });
  }
  return rows.sort((a, b) => (a.profile?.fullName ?? "").localeCompare(b.profile?.fullName ?? ""));
}

export function studentsOfHostels(db: DemoDb, hostelIds: string[]): StudentRow[] {
  return studentsDirectory(db, {}, hostelIds);
}

export interface HostelDetail {
  hostel: Hostel;
  buildings: { id: string; name: string; floors: { id: string; name: string; rooms: (Room & { occupied: number })[] }[] }[];
  students: number;
  capacity: number;
  outside: number;
  overdue: number;
  pending: number;
  wardens: { warden: Warden; name: string }[];
}

export function hostelDetail(db: DemoDb, hostelId: string): HostelDetail | null {
  const hostel = db.hostels.find((h) => h.id === hostelId);
  if (!hostel) return null;
  const students = db.students.filter((s) => s.hostelId === hostelId && s.status === "active");
  const buildings = db.buildings
    .filter((b) => b.hostelId === hostelId)
    .map((b) => ({
      id: b.id,
      name: b.name,
      floors: db.floors
        .filter((f) => f.buildingId === b.id)
        .sort((a, c) => a.level - c.level)
        .map((f) => ({
          id: f.id,
          name: f.name,
          rooms: db.rooms
            .filter((r) => r.floorId === f.id)
            .sort((a, c) => a.number.localeCompare(c.number))
            .map((r) => ({
              ...r,
              occupied: db.students.filter((s) => s.status === "active" && s.roomId === r.id).length,
            })),
        })),
    }));
  const reqs = db.requests.filter((r) => r.hostelId === hostelId);
  return {
    hostel,
    buildings,
    students: students.length,
    capacity: hostel.capacity,
    outside: reqs.filter((r) => isOutsideState(r.state)).length,
    overdue: reqs.filter((r) => r.state === "OVERDUE").length,
    pending: reqs.filter((r) => r.state === "PENDING").length,
    wardens: db.wardens
      .filter((w) => w.hostelIds.includes(hostelId))
      .map((warden) => ({ warden, name: profileName(db, warden.profileId) })),
  };
}

export function roomOccupancy(db: DemoDb, roomId: string): number {
  return db.students.filter((s) => s.status === "active" && s.roomId === roomId).length;
}
