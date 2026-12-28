import { addDaysToDateKey, dateKeyInTz, minutesBetween, startOfZonedDayUtc } from "./time";
import type { DemoDb, ExitRequest, ReasonCategory } from "./types";
import { OUTSIDE_STATES, type ExitRequestState } from "./workflow";

const OUTSIDE: readonly ExitRequestState[] = OUTSIDE_STATES;

export interface OverviewStats {
  totalStudents: number;
  totalHostels: number;
  totalWardens: number;
  totalRooms: number;
  occupiedRooms: number;
  occupancyPct: number;
  bedOccupancyPct: number;
  inside: number;
  outside: number;
  pending: number;
  needsClarification: number;
  approvedNotLeft: number;
  returnPending: number;
  overdue: number;
  emergencyPending: number;
  todayRequests: number;
  todayDepartures: number;
  todayReturns: number;
}

export interface HostelSummary {
  hostelId: string;
  name: string;
  code: string;
  type: string;
  status: string;
  wardenNames: string[];
  students: number;
  capacity: number;
  rooms: number;
  occupiedRooms: number;
  outside: number;
  overdue: number;
  pending: number;
  todayDepartures: number;
  todayReturns: number;
  occupancyPct: number;
  lastActivityAt: string | null;
}

function inRange(iso: string | null | undefined, fromMs: number, toMs: number): boolean {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  return t >= fromMs && t <= toMs;
}

function scopeRequests(db: DemoDb, hostelIds?: string[]): ExitRequest[] {
  if (!hostelIds) return db.requests;
  const set = new Set(hostelIds);
  return db.requests.filter((r) => set.has(r.hostelId));
}

export function computeOverview(
  db: DemoDb,
  now: Date,
  opts: { hostelIds?: string[] } = {},
): OverviewStats {
  const tz = db.institution.timezone;
  const hostelSet = opts.hostelIds ? new Set(opts.hostelIds) : null;
  const hostels = db.hostels.filter((h) => h.status === "active" && (!hostelSet || hostelSet.has(h.id)));
  const hostelIds = new Set(hostels.map((h) => h.id));
  const students = db.students.filter((s) => s.status === "active" && hostelIds.has(s.hostelId));
  const requests = scopeRequests(db, opts.hostelIds).filter((r) => hostelIds.has(r.hostelId));
  const events = db.events.filter((e) => hostelIds.has(e.hostelId));
  const rooms = db.rooms.filter((r) => hostelIds.has(r.hostelId));
  const wardens = db.wardens.filter(
    (w) => w.status === "active" && w.hostelIds.some((h) => hostelIds.has(h)),
  );

  const occupiedRoomIds = new Set(students.map((s) => s.roomId).filter(Boolean));
  const dayStart = startOfZonedDayUtc(now, tz).getTime();
  const dayEnd = dayStart + 24 * 3600 * 1000;

  const outsideRequests = requests.filter((r) => OUTSIDE.includes(r.state));
  const outsideStudentIds = new Set(outsideRequests.map((r) => r.studentId));
  const totalStudents = students.length;
  const outside = outsideStudentIds.size;
  const totalCapacity = hostels.reduce((sum, h) => sum + h.capacity, 0);

  return {
    totalStudents,
    totalHostels: hostels.length,
    totalWardens: wardens.length,
    totalRooms: rooms.length,
    occupiedRooms: occupiedRoomIds.size,
    occupancyPct: rooms.length ? Math.round((occupiedRoomIds.size / rooms.length) * 100) : 0,
    bedOccupancyPct: totalCapacity ? Math.round((totalStudents / totalCapacity) * 100) : 0,
    inside: Math.max(0, totalStudents - outside),
    outside,
    pending: requests.filter((r) => r.state === "PENDING").length,
    needsClarification: requests.filter((r) => r.state === "NEEDS_CLARIFICATION").length,
    approvedNotLeft: requests.filter((r) => r.state === "APPROVED").length,
    returnPending: requests.filter((r) => r.state === "RETURN_PENDING").length,
    overdue: requests.filter((r) => r.state === "OVERDUE").length,
    emergencyPending: requests.filter((r) => r.state === "PENDING" && r.isEmergency).length,
    todayRequests: requests.filter((r) => inRange(r.submittedAt, dayStart, dayEnd)).length,
    todayDepartures: events.filter((e) => e.type === "EXIT_VERIFIED" && inRange(e.occurredAt, dayStart, dayEnd)).length,
    todayReturns: events.filter((e) => e.type === "RETURN_VERIFIED" && inRange(e.occurredAt, dayStart, dayEnd)).length,
  };
}

export function getHostelSummaries(db: DemoDb, now: Date): HostelSummary[] {
  const tz = db.institution.timezone;
  const dayStart = startOfZonedDayUtc(now, tz).getTime();
  const dayEnd = dayStart + 24 * 3600 * 1000;
  return db.hostels.map((hostel) => {
    const students = db.students.filter((s) => s.hostelId === hostel.id && s.status === "active");
    const requests = db.requests.filter((r) => r.hostelId === hostel.id);
    const events = db.events.filter((e) => e.hostelId === hostel.id);
    const rooms = db.rooms.filter((r) => r.hostelId === hostel.id);
    const occupied = new Set(students.map((s) => s.roomId).filter(Boolean));
    const wardenIds = db.wardens.filter((w) => w.hostelIds.includes(hostel.id)).map((w) => w.profileId);
    const wardenNames = db.profiles.filter((p) => wardenIds.includes(p.id)).map((p) => p.fullName);
    const lastEvent = events
      .map((e) => e.occurredAt)
      .sort()
      .at(-1);
    return {
      hostelId: hostel.id,
      name: hostel.name,
      code: hostel.code,
      type: hostel.type,
      status: hostel.status,
      wardenNames,
      students: students.length,
      capacity: hostel.capacity,
      rooms: rooms.length,
      occupiedRooms: occupied.size,
      outside: requests.filter((r) => OUTSIDE.includes(r.state)).length,
      overdue: requests.filter((r) => r.state === "OVERDUE").length,
      pending: requests.filter((r) => r.state === "PENDING").length,
      todayDepartures: events.filter((e) => e.type === "EXIT_VERIFIED" && inRange(e.occurredAt, dayStart, dayEnd)).length,
      todayReturns: events.filter((e) => e.type === "RETURN_VERIFIED" && inRange(e.occurredAt, dayStart, dayEnd)).length,
      occupancyPct: hostel.capacity ? Math.min(100, Math.round((students.length / hostel.capacity) * 100)) : 0,
      lastActivityAt: lastEvent ?? null,
    };
  });
}

export interface TrendPoint {
  date: string; // YYYY-MM-DD (institution timezone)
  label: string;
  requests: number;
  departures: number;
  returns: number;
  overdue: number;
}

export function getTrendSeries(
  db: DemoDb,
  now: Date,
  days = 14,
  hostelIds?: string[],
): TrendPoint[] {
  const tz = db.institution.timezone;
  const todayKey = dateKeyInTz(now, tz);
  const keys: string[] = [];
  for (let i = days - 1; i >= 0; i--) keys.push(addDaysToDateKey(todayKey, -i));
  const index = new Map(keys.map((k, i) => [k, i]));
  const series: TrendPoint[] = keys.map((key) => ({
    date: key,
    label: new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(
      new Date(`${key}T00:00:00Z`),
    ),
    requests: 0,
    departures: 0,
    returns: 0,
    overdue: 0,
  }));
  const set = hostelIds ? new Set(hostelIds) : null;
  for (const req of db.requests) {
    if (set && !set.has(req.hostelId)) continue;
    if (req.submittedAt) {
      const i = index.get(dateKeyInTz(req.submittedAt, tz));
      if (i !== undefined) series[i].requests += 1;
    }
  }
  for (const ev of db.events) {
    if (set && !set.has(ev.hostelId)) continue;
    const i = index.get(dateKeyInTz(ev.occurredAt, tz));
    if (i === undefined) continue;
    if (ev.type === "EXIT_VERIFIED") series[i].departures += 1;
    else if (ev.type === "RETURN_VERIFIED") series[i].returns += 1;
    else if (ev.type === "OVERDUE_FLAGGED") series[i].overdue += 1;
  }
  return series;
}

export interface DepartmentRow {
  departmentId: string;
  code: string;
  name: string;
  students: number;
  requests: number;
  outside: number;
  overdue: number;
}

export function getDepartmentComparison(db: DemoDb, now: Date, days = 30): DepartmentRow[] {
  const from = now.getTime() - days * 24 * 3600 * 1000;
  return db.departments
    .map((dept) => {
      const students = db.students.filter((s) => s.departmentId === dept.id && s.status === "active");
      const studentIds = new Set(students.map((s) => s.id));
      const requests = db.requests.filter(
        (r) => studentIds.has(r.studentId) && !!r.submittedAt && new Date(r.submittedAt).getTime() >= from,
      );
      return {
        departmentId: dept.id,
        code: dept.code,
        name: dept.name,
        students: students.length,
        requests: requests.length,
        outside: db.requests.filter((r) => studentIds.has(r.studentId) && OUTSIDE.includes(r.state)).length,
        overdue: db.requests.filter((r) => studentIds.has(r.studentId) && r.state === "OVERDUE").length,
      };
    })
    .filter((row) => row.students > 0 || row.requests > 0)
    .sort((a, b) => b.requests - a.requests);
}

export interface ReasonBucket {
  category: ReasonCategory;
  count: number;
  pct: number;
}

export function getReasonDistribution(db: DemoDb, from: Date, to: Date, hostelIds?: string[]): ReasonBucket[] {
  const set = hostelIds ? new Set(hostelIds) : null;
  const counts = new Map<ReasonCategory, number>();
  let total = 0;
  for (const r of db.requests) {
    if (set && !set.has(r.hostelId)) continue;
    if (!r.submittedAt) continue;
    const t = new Date(r.submittedAt).getTime();
    if (t < from.getTime() || t > to.getTime()) continue;
    counts.set(r.reasonCategory, (counts.get(r.reasonCategory) ?? 0) + 1);
    total += 1;
  }
  return [...counts.entries()]
    .map(([category, count]) => ({ category, count, pct: total ? Math.round((count / total) * 100) : 0 }))
    .sort((a, b) => b.count - a.count);
}

export interface ApprovalMetrics {
  approved: number;
  rejected: number;
  decided: number;
  approvalRatePct: number;
  avgApprovalMinutes: number;
  pending: number;
}

export function getApprovalMetrics(db: DemoDb, from: Date, to: Date, hostelIds?: string[]): ApprovalMetrics {
  const set = hostelIds ? new Set(hostelIds) : null;
  let approved = 0;
  let rejected = 0;
  let totalMinutes = 0;
  let timed = 0;
  let pending = 0;
  for (const r of db.requests) {
    if (set && !set.has(r.hostelId)) continue;
    if (r.state === "PENDING") pending += 1;
    if (!r.submittedAt || !r.decidedAt) continue;
    const decided = new Date(r.decidedAt).getTime();
    if (decided < from.getTime() || decided > to.getTime()) continue;
    if (r.state === "REJECTED") {
      rejected += 1;
      totalMinutes += Math.max(0, minutesBetween(r.submittedAt, r.decidedAt));
      timed += 1;
    } else if (r.decidedAt) {
      // Approved (may have moved on to later states)
      approved += 1;
      totalMinutes += Math.max(0, minutesBetween(r.submittedAt, r.decidedAt));
      timed += 1;
    }
  }
  const decided = approved + rejected;
  return {
    approved,
    rejected,
    decided,
    approvalRatePct: decided ? Math.round((approved / decided) * 100) : 0,
    avgApprovalMinutes: timed ? Math.round(totalMinutes / timed) : 0,
    pending,
  };
}

export interface LateReturnSummary {
  returned: number;
  onTime: number;
  late: number;
  lateRatePct: number;
  avgLateMinutes: number;
}

export function getLateReturnSummary(db: DemoDb, from: Date, to: Date, hostelIds?: string[]): LateReturnSummary {
  const set = hostelIds ? new Set(hostelIds) : null;
  let returned = 0;
  let late = 0;
  let lateMinutesSum = 0;
  for (const r of db.requests) {
    if (set && !set.has(r.hostelId)) continue;
    if (r.state !== "RETURNED" || !r.returnedAt) continue;
    const t = new Date(r.returnedAt).getTime();
    if (t < from.getTime() || t > to.getTime()) continue;
    returned += 1;
    const wasLate =
      !!r.overdueFlaggedAt || new Date(r.returnedAt).getTime() > new Date(r.expectedReturnAt).getTime();
    if (wasLate) {
      late += 1;
      lateMinutesSum += Math.max(0, minutesBetween(r.expectedReturnAt, r.returnedAt));
    }
  }
  return {
    returned,
    onTime: returned - late,
    late,
    lateRatePct: returned ? Math.round((late / returned) * 100) : 0,
    avgLateMinutes: late ? Math.round(lateMinutesSum / late) : 0,
  };
}

export interface OccupancyTrendPoint {
  date: string;
  label: string;
  occupancyPct: number;
  outside: number;
}

/**
 * Occupancy trend (approximation from event history): reconstructs how many
 * students were outside at the end of each local day by replaying movement events.
 */
export function getOccupancyTrend(db: DemoDb, now: Date, days = 14): OccupancyTrendPoint[] {
  const tz = db.institution.timezone;
  const todayKey = dateKeyInTz(now, tz);
  const keys: string[] = [];
  for (let i = days - 1; i >= 0; i--) keys.push(addDaysToDateKey(todayKey, -i));
  const activeStudents = db.students.filter((s) => s.status === "active").length || 1;

  const netByDay = new Map<string, number>();
  for (const ev of db.events) {
    const key = dateKeyInTz(ev.occurredAt, tz);
    if (ev.type === "EXIT_VERIFIED") netByDay.set(key, (netByDay.get(key) ?? 0) + 1);
    if (ev.type === "RETURN_VERIFIED") netByDay.set(key, (netByDay.get(key) ?? 0) - 1);
  }
  // Baseline outside count at the start of the window = current outside − net change in window.
  const currentOutside = db.requests.filter((r) => OUTSIDE.includes(r.state)).length;
  let netInWindow = 0;
  for (const key of keys) netInWindow += netByDay.get(key) ?? 0;
  let outside = Math.max(0, currentOutside - netInWindow);
  return keys.map((key) => {
    outside = Math.max(0, outside + (netByDay.get(key) ?? 0));
    return {
      date: key,
      label: new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(
        new Date(`${key}T00:00:00Z`),
      ),
      outside,
      occupancyPct: Math.max(0, Math.min(100, Math.round(((activeStudents - outside) / activeStudents) * 100))),
    };
  });
}

export interface AlertItem {
  id: string;
  tone: "danger" | "warning" | "info";
  kind: "overdue" | "pending_sla" | "emergency" | "awaiting_gate" | "data_quality";
  title: string;
  detail: string;
  href?: string;
}

/** Derived alerts for the owner console. Factual only — no accusations or risk scores. */
export function computeAlerts(db: DemoDb, now: Date): AlertItem[] {
  const alerts: AlertItem[] = [];
  const studentName = (id: string) => {
    const s = db.students.find((x) => x.id === id);
    const p = s ? db.profiles.find((x) => x.id === s.profileId) : undefined;
    return p?.fullName ?? "Student";
  };
  const hostelName = (id: string) => db.hostels.find((h) => h.id === id)?.name ?? "Hostel";
  const roomNum = (id: string) => {
    const s = db.students.find((x) => x.id === id);
    return s?.roomId ? db.rooms.find((r) => r.id === s.roomId)?.number ?? "—" : "—";
  };

  for (const r of db.requests) {
    if (r.state === "OVERDUE") {
      const mins = Math.max(0, Math.floor((now.getTime() - new Date(r.expectedReturnAt).getTime()) / 60000));
      const hours = Math.floor(mins / 60);
      alerts.push({
        id: `overdue-${r.id}`,
        tone: "danger",
        kind: "overdue",
        title: `${studentName(r.studentId)} is overdue`,
        detail: `${hostelName(r.hostelId)} · Room ${roomNum(r.studentId)} · expected back ${hours > 0 ? `${hours} h ${mins % 60} min` : `${mins} min`} ago`,
        href: "/owner/movement?filter=overdue",
      });
    }
  }
  for (const r of db.requests) {
    if (r.state === "PENDING" && r.isEmergency) {
      alerts.push({
        id: `emergency-${r.id}`,
        tone: "danger",
        kind: "emergency",
        title: `Emergency request waiting: ${studentName(r.studentId)}`,
        detail: `${hostelName(r.hostelId)} · submitted ${Math.max(0, Math.floor((now.getTime() - new Date(r.submittedAt ?? r.createdAt).getTime()) / 60000))} min ago`,
      });
    }
  }
  for (const r of db.requests) {
    if (r.state === "PENDING" && r.submittedAt) {
      const waited = Math.floor((now.getTime() - new Date(r.submittedAt).getTime()) / 60000);
      if (waited >= db.settings.approvalSlaMinutes) {
        alerts.push({
          id: `sla-${r.id}`,
          tone: "warning",
          kind: "pending_sla",
          title: `Approval pending for ${waited} min`,
          detail: `${studentName(r.studentId)} · ${hostelName(r.hostelId)} · SLA ${db.settings.approvalSlaMinutes} min`,
        });
      }
    }
    if (r.state === "APPROVED" && r.decidedAt) {
      const waited = Math.floor((now.getTime() - new Date(r.decidedAt).getTime()) / 60000);
      if (waited >= 30) {
        alerts.push({
          id: `gate-${r.id}`,
          tone: "warning",
          kind: "awaiting_gate",
          title: `Approved but not verified at gate (${waited} min)`,
          detail: `${studentName(r.studentId)} · ${hostelName(r.hostelId)}`,
        });
      }
    }
  }
  // Data quality: active students without a room, or rooms over capacity.
  const unassigned = db.students.filter((s) => s.status === "active" && !s.roomId);
  if (unassigned.length > 0) {
    alerts.push({
      id: "dq-no-room",
      tone: "info",
      kind: "data_quality",
      title: `${unassigned.length} active student${unassigned.length > 1 ? "s" : ""} without a room`,
      detail: "Assign rooms from Students to keep occupancy accurate.",
      href: "/owner/students?filter=no-room",
    });
  }
  for (const room of db.rooms) {
    const count = db.students.filter((s) => s.status === "active" && s.roomId === room.id).length;
    if (count > room.capacity) {
      alerts.push({
        id: `dq-over-${room.id}`,
        tone: "warning",
        kind: "data_quality",
        title: `Room ${room.number} is over capacity (${count}/${room.capacity})`,
        detail: hostelName(room.hostelId),
      });
    }
  }
  // De-duplicate by id and sort: danger → warning → info.
  const order = { danger: 0, warning: 1, info: 2 } as const;
  return alerts
    .filter((a, i, arr) => arr.findIndex((x) => x.id === a.id) === i)
    .sort((a, b) => order[a.tone] - order[b.tone]);
}
