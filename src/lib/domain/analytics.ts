import {
  addDaysToDateKey,
  dateKeyInTz,
  formatDuration,
  localeFor,
  minutesBetween,
  startOfZonedDayUtc,
  zonedParts,
} from "./time";
import { eachDateKeyInRange } from "./ranges";
import { distributionLabel, hasTranslationKey, translator, type TFunction } from "@/i18n";
import {
  ACADEMIC_CATEGORIES,
  type AcademicSubcategory,
  type DemoDb,
  type EmergencyType,
  type ExitRequest,
  type Language,
  type ReasonCategory,
} from "./types";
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
  lang: Language = "en",
): TrendPoint[] {
  const tz = db.institution.timezone;
  const todayKey = dateKeyInTz(now, tz);
  const keys: string[] = [];
  for (let i = days - 1; i >= 0; i--) keys.push(addDaysToDateKey(todayKey, -i));
  const index = new Map(keys.map((k, i) => [k, i]));
  const series: TrendPoint[] = keys.map((key) => ({
    date: key,
    label: new Intl.DateTimeFormat(localeFor(lang), { day: "numeric", month: "short", timeZone: "UTC" }).format(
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
export function getOccupancyTrend(
  db: DemoDb,
  now: Date,
  days = 14,
  lang: Language = "en",
): OccupancyTrendPoint[] {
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
      label: new Intl.DateTimeFormat(localeFor(lang), { day: "numeric", month: "short", timeZone: "UTC" }).format(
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
export function computeAlerts(
  db: DemoDb,
  now: Date,
  t: TFunction = translator("en"),
  lang: Language = "en",
): AlertItem[] {
  const alerts: AlertItem[] = [];
  const studentName = (id: string) => {
    const s = db.students.find((x) => x.id === id);
    const p = s ? db.profiles.find((x) => x.id === s.profileId) : undefined;
    return p?.fullName ?? t("report.row.student");
  };
  const hostelName = (id: string) => db.hostels.find((h) => h.id === id)?.name ?? t("common.hostel");
  const roomNum = (id: string) => {
    const s = db.students.find((x) => x.id === id);
    return s?.roomId ? db.rooms.find((r) => r.id === s.roomId)?.number ?? "—" : "—";
  };
  const emergencyTypeLabel = (type: string) => distributionLabel(type, t, "emergency");
  const emergencyStatusLabel = (status: string) => {
    const key = `owner.emergency.status.${status}`;
    return hasTranslationKey(key) ? t(key) : status;
  };

  for (const r of db.requests) {
    if (r.state === "OVERDUE") {
      const mins = Math.max(0, Math.floor((now.getTime() - new Date(r.expectedReturnAt).getTime()) / 60000));
      alerts.push({
        id: `overdue-${r.id}`,
        tone: "danger",
        kind: "overdue",
        title: t("alert.overdue.title", { student: studentName(r.studentId) }),
        detail: t("alert.overdue.detail", {
          hostel: hostelName(r.hostelId),
          room: roomNum(r.studentId),
          ago: formatDuration(mins, lang),
        }),
        href: "/owner/movement?filter=overdue",
      });
    }
  }
  for (const ev of db.emergencyEvents ?? []) {
    if (ev.status === "resolved") continue;
    const mins = Math.max(0, Math.floor((now.getTime() - new Date(ev.createdAt).getTime()) / 60000));
    alerts.push({
      id: `emergency-event-${ev.id}`,
      tone: ev.status === "open" ? "danger" : "warning",
      kind: "emergency",
      title: t("alert.emergencyEvent.title", {
        type: emergencyTypeLabel(ev.type),
        student: studentName(ev.studentId),
      }),
      detail: `${t("alert.emergencyEvent.detail", {
        hostel: hostelName(ev.hostelId),
        room: roomNum(ev.studentId),
        status: emergencyStatusLabel(ev.status),
        minutes: mins,
      })}${ev.escalatedAt ? t("alert.emergencyEvent.escalated") : ""}`,
      href: "/owner/emergencies",
    });
  }
  for (const r of db.requests) {
    if (r.state === "PENDING" && r.isEmergency) {
      alerts.push({
        id: `emergency-${r.id}`,
        tone: "danger",
        kind: "emergency",
        title: t("alert.emergencyRequest.title", { student: studentName(r.studentId) }),
        detail: t("alert.emergencyRequest.detail", {
          hostel: hostelName(r.hostelId),
          minutes: Math.max(0, Math.floor((now.getTime() - new Date(r.submittedAt ?? r.createdAt).getTime()) / 60000)),
        }),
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
          title: t("alert.pendingSla.title", { minutes: waited }),
          detail: t("alert.pendingSla.detail", {
            student: studentName(r.studentId),
            hostel: hostelName(r.hostelId),
            sla: db.settings.approvalSlaMinutes,
          }),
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
          title: t("alert.gate.title", { minutes: waited }),
          detail: t("alert.gate.detail", {
            student: studentName(r.studentId),
            hostel: hostelName(r.hostelId),
          }),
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
      title: t("alert.noRoom.title", { count: unassigned.length }),
      detail: t("alert.noRoom.detail"),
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
        title: t("alert.overCapacity.title", { room: room.number, count, capacity: room.capacity }),
        detail: t("alert.overCapacity.detail", { hostel: hostelName(room.hostelId) }),
      });
    }
  }
  // De-duplicate by id and sort: danger → warning → info.
  const order = { danger: 0, warning: 1, info: 2 } as const;
  return alerts
    .filter((a, i, arr) => arr.findIndex((x) => x.id === a.id) === i)
    .sort((a, b) => order[a.tone] - order[b.tone]);
}

// ───────────────────────────── Date-range analytics ─────────────────────────────
// All functions below operate on an explicit [from, to] UTC interval (from
// `resolveDateRange`) so every owner screen/report can be driven by the same
// mandatory date filter. Facts only — no scores, no predictions.

function inWindow(iso: string | null | undefined, fromMs: number, toMs: number): boolean {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  return t >= fromMs && t <= toMs;
}

export interface HistoricalStats {
  fromIso: string;
  toIso: string;
  totalDays: number;
  activeDays: number;
  requests: number;
  decided: number;
  approved: number;
  rejected: number;
  approvalRatePct: number;
  avgApprovalMinutes: number;
  pendingNow: number;
  departures: number;
  returns: number;
  overdueFlags: number;
  returnedTrips: number;
  lateReturns: number;
  onTimeReturns: number;
  lateReturnPct: number;
  avgReturnDelayMinutes: number;
  completedTrips: number;
  totalTimeOutsideMinutes: number;
  avgTimeOutsideMinutes: number;
  uniqueStudents: number;
  academicRequests: number;
  academicPct: number;
  emergenciesReported: number;
  emergenciesResolved: number;
}

export function computeHistoricalStats(
  db: DemoDb,
  from: Date,
  to: Date,
  hostelIds?: string[],
): HistoricalStats {
  const tz = db.institution.timezone;
  const set = hostelIds ? new Set(hostelIds) : null;
  const fromMs = from.getTime();
  const toMs = to.getTime();
  const scoped = (hostelId: string) => !set || set.has(hostelId);
  const requests = db.requests.filter((r) => scoped(r.hostelId));
  const events = db.events.filter((e) => scoped(e.hostelId));
  const emergencies = (db.emergencyEvents ?? []).filter((e) => scoped(e.hostelId));

  const submitted = requests.filter((r) => inWindow(r.submittedAt, fromMs, toMs));
  const decidedReqs = requests.filter((r) => inWindow(r.decidedAt, fromMs, toMs));
  const approvedReqs = decidedReqs.filter((r) => r.state !== "REJECTED");
  const rejectedReqs = decidedReqs.filter((r) => r.state === "REJECTED");
  const timed = decidedReqs.filter((r) => !!r.submittedAt && !!r.decidedAt);
  const avgApprovalMinutes = timed.length
    ? Math.round(timed.reduce((sum, r) => sum + Math.max(0, minutesBetween(r.submittedAt!, r.decidedAt!)), 0) / timed.length)
    : 0;
  const departures = events.filter((e) => e.type === "EXIT_VERIFIED" && inWindow(e.occurredAt, fromMs, toMs)).length;
  const returns = events.filter((e) => e.type === "RETURN_VERIFIED" && inWindow(e.occurredAt, fromMs, toMs)).length;
  const overdueFlags = events.filter((e) => e.type === "OVERDUE_FLAGGED" && inWindow(e.occurredAt, fromMs, toMs)).length;

  const returnedReqs = requests.filter((r) => r.state === "RETURNED" && inWindow(r.returnedAt, fromMs, toMs));
  let lateReturns = 0;
  let delaySum = 0;
  for (const r of returnedReqs) {
    const isLate = !!r.overdueFlaggedAt || new Date(r.returnedAt!).getTime() > new Date(r.expectedReturnAt).getTime();
    if (isLate) {
      lateReturns += 1;
      delaySum += Math.max(0, minutesBetween(r.expectedReturnAt, r.returnedAt!));
    }
  }
  const completed = requests.filter(
    (r) => !!r.exitedAt && !!r.returnedAt && inWindow(r.returnedAt, fromMs, toMs),
  );
  const totalOutside = completed.reduce(
    (sum, r) => sum + Math.max(0, minutesBetween(r.exitedAt!, r.returnedAt!)),
    0,
  );

  const tzDays = eachDateKeyInRange({
    fromKey: dateKeyInTz(from, tz),
    toKey: dateKeyInTz(to, tz),
  });
  const daySet = new Set(tzDays);
  const active = new Set<string>();
  for (const r of submitted) active.add(dateKeyInTz(r.submittedAt!, tz));
  for (const e of events) {
    if (e.type === "EXIT_VERIFIED" || e.type === "RETURN_VERIFIED" || e.type === "OVERDUE_FLAGGED") {
      if (inWindow(e.occurredAt, fromMs, toMs)) active.add(dateKeyInTz(e.occurredAt, tz));
    }
  }
  for (const em of emergencies) {
    if (inWindow(em.createdAt, fromMs, toMs)) active.add(dateKeyInTz(em.createdAt, tz));
  }
  for (const key of [...active]) if (!daySet.has(key)) active.delete(key);

  const academicRequests = submitted.filter((r) => ACADEMIC_CATEGORIES.includes(r.reasonCategory)).length;
  const decidedCount = approvedReqs.length + rejectedReqs.length;

  return {
    fromIso: from.toISOString(),
    toIso: to.toISOString(),
    totalDays: tzDays.length,
    activeDays: active.size,
    requests: submitted.length,
    decided: decidedCount,
    approved: approvedReqs.length,
    rejected: rejectedReqs.length,
    approvalRatePct: decidedCount ? Math.round((approvedReqs.length / decidedCount) * 100) : 0,
    avgApprovalMinutes,
    pendingNow: requests.filter((r) => r.state === "PENDING").length,
    departures,
    returns,
    overdueFlags,
    returnedTrips: returnedReqs.length,
    lateReturns,
    onTimeReturns: returnedReqs.length - lateReturns,
    lateReturnPct: returnedReqs.length ? Math.round((lateReturns / returnedReqs.length) * 100) : 0,
    avgReturnDelayMinutes: lateReturns ? Math.round(delaySum / lateReturns) : 0,
    completedTrips: completed.length,
    totalTimeOutsideMinutes: totalOutside,
    avgTimeOutsideMinutes: completed.length ? Math.round(totalOutside / completed.length) : 0,
    uniqueStudents: new Set(submitted.map((r) => r.studentId)).size,
    academicRequests,
    academicPct: submitted.length ? Math.round((academicRequests / submitted.length) * 100) : 0,
    emergenciesReported: emergencies.filter((e) => inWindow(e.createdAt, fromMs, toMs)).length,
    emergenciesResolved: emergencies.filter((e) => inWindow(e.resolvedAt, fromMs, toMs)).length,
  };
}

/** Daily trend series between two range boundaries (institution timezone). */
export function getTrendSeriesRange(
  db: DemoDb,
  from: Date,
  to: Date,
  hostelIds?: string[],
  lang: Language = "en",
): TrendPoint[] {
  const tz = db.institution.timezone;
  const keys = eachDateKeyInRange({ fromKey: dateKeyInTz(from, tz), toKey: dateKeyInTz(to, tz) });
  const index = new Map(keys.map((k, i) => [k, i]));
  const series: TrendPoint[] = keys.map((key) => ({
    date: key,
    label: new Intl.DateTimeFormat(localeFor(lang), { day: "numeric", month: "short", timeZone: "UTC" }).format(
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

export interface AcademicSplit {
  academic: number;
  other: number;
  total: number;
  academicPct: number;
  bySubcategory: { subcategory: AcademicSubcategory; label: string; count: number }[];
}

export function getAcademicSplit(db: DemoDb, from: Date, to: Date, hostelIds?: string[]): AcademicSplit {
  const set = hostelIds ? new Set(hostelIds) : null;
  const fromMs = from.getTime();
  const toMs = to.getTime();
  const subCounts = new Map<AcademicSubcategory, number>();
  let academic = 0;
  let total = 0;
  for (const r of db.requests) {
    if (set && !set.has(r.hostelId)) continue;
    if (!inWindow(r.submittedAt, fromMs, toMs)) continue;
    total += 1;
    if (ACADEMIC_CATEGORIES.includes(r.reasonCategory)) {
      academic += 1;
      if (r.academicSubcategory) {
        const key = r.academicSubcategory as AcademicSubcategory;
        subCounts.set(key, (subCounts.get(key) ?? 0) + 1);
      }
    }
  }
  return {
    academic,
    other: total - academic,
    total,
    academicPct: total ? Math.round((academic / total) * 100) : 0,
    bySubcategory: [...subCounts.entries()]
      .map(([subcategory, count]) => ({ subcategory, label: subcategory.replace(/_/g, " "), count }))
      .sort((a, b) => b.count - a.count),
  };
}

export interface TimeOutsideMetrics {
  trips: number;
  avgMinutes: number;
  medianMinutes: number;
  longestMinutes: number;
}

export function getTimeOutsideMetrics(db: DemoDb, from: Date, to: Date, hostelIds?: string[]): TimeOutsideMetrics {
  const set = hostelIds ? new Set(hostelIds) : null;
  const fromMs = from.getTime();
  const toMs = to.getTime();
  const durations: number[] = [];
  for (const r of db.requests) {
    if (set && !set.has(r.hostelId)) continue;
    if (!r.exitedAt || !r.returnedAt) continue;
    if (!inWindow(r.returnedAt, fromMs, toMs)) continue;
    durations.push(Math.max(0, minutesBetween(r.exitedAt, r.returnedAt)));
  }
  durations.sort((a, b) => a - b);
  const total = durations.reduce((s, d) => s + d, 0);
  const median =
    durations.length === 0
      ? 0
      : durations.length % 2 === 1
        ? durations[Math.floor(durations.length / 2)]
        : Math.round((durations[durations.length / 2 - 1] + durations[durations.length / 2]) / 2);
  return {
    trips: durations.length,
    avgMinutes: durations.length ? Math.round(total / durations.length) : 0,
    medianMinutes: median,
    longestMinutes: durations.at(-1) ?? 0,
  };
}

export interface ReturnDelayStats {
  returned: number;
  onTime: number;
  late: number;
  latePct: number;
  avgDelayMinutes: number;
  maxDelayMinutes: number;
  overdueFlags: number;
}

export function getReturnDelayStats(db: DemoDb, from: Date, to: Date, hostelIds?: string[]): ReturnDelayStats {
  const set = hostelIds ? new Set(hostelIds) : null;
  const fromMs = from.getTime();
  const toMs = to.getTime();
  let returned = 0;
  let late = 0;
  let delaySum = 0;
  let maxDelay = 0;
  let overdueFlags = 0;
  for (const r of db.requests) {
    if (set && !set.has(r.hostelId)) continue;
    if (inWindow(r.overdueFlaggedAt, fromMs, toMs)) overdueFlags += 1;
    if (r.state !== "RETURNED" || !inWindow(r.returnedAt, fromMs, toMs)) continue;
    returned += 1;
    const isLate = !!r.overdueFlaggedAt || new Date(r.returnedAt!).getTime() > new Date(r.expectedReturnAt).getTime();
    if (isLate) {
      late += 1;
      const delay = Math.max(0, minutesBetween(r.expectedReturnAt, r.returnedAt!));
      delaySum += delay;
      maxDelay = Math.max(maxDelay, delay);
    }
  }
  return {
    returned,
    onTime: returned - late,
    late,
    latePct: returned ? Math.round((late / returned) * 100) : 0,
    avgDelayMinutes: late ? Math.round(delaySum / late) : 0,
    maxDelayMinutes: maxDelay,
    overdueFlags,
  };
}

export interface HourBucket {
  hour: number;
  label: string;
  count: number;
}

export interface PeakPeriods {
  departures: HourBucket[];
  returns: HourBucket[];
  peakDeparture: HourBucket | null;
  peakReturn: HourBucket | null;
}

function emptyHourBuckets(): HourBucket[] {
  return Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: `${String(hour).padStart(2, "0")}:00`,
    count: 0,
  }));
}

function peakOf(buckets: HourBucket[]): HourBucket | null {
  let best: HourBucket | null = null;
  for (const b of buckets) {
    if (b.count > 0 && (!best || b.count > best.count)) best = b;
  }
  return best;
}

export function getPeakPeriods(db: DemoDb, from: Date, to: Date, hostelIds?: string[]): PeakPeriods {
  const tz = db.institution.timezone;
  const set = hostelIds ? new Set(hostelIds) : null;
  const fromMs = from.getTime();
  const toMs = to.getTime();
  const departures = emptyHourBuckets();
  const returns = emptyHourBuckets();
  for (const ev of db.events) {
    if (set && !set.has(ev.hostelId)) continue;
    if (!inWindow(ev.occurredAt, fromMs, toMs)) continue;
    if (ev.type !== "EXIT_VERIFIED" && ev.type !== "RETURN_VERIFIED") continue;
    const hour = zonedParts(ev.occurredAt, tz).hour;
    if (ev.type === "EXIT_VERIFIED") departures[hour].count += 1;
    else returns[hour].count += 1;
  }
  return {
    departures,
    returns,
    peakDeparture: peakOf(departures),
    peakReturn: peakOf(returns),
  };
}

export interface ActiveDaysSummary {
  totalDays: number;
  activeDays: number;
  activeKeys: string[];
}

export function getActiveDays(db: DemoDb, from: Date, to: Date, hostelIds?: string[]): ActiveDaysSummary {
  const tz = db.institution.timezone;
  const set = hostelIds ? new Set(hostelIds) : null;
  const fromMs = from.getTime();
  const toMs = to.getTime();
  const keys = eachDateKeyInRange({ fromKey: dateKeyInTz(from, tz), toKey: dateKeyInTz(to, tz) });
  const active = new Set<string>();
  for (const r of db.requests) {
    if (set && !set.has(r.hostelId)) continue;
    if (inWindow(r.submittedAt, fromMs, toMs)) active.add(dateKeyInTz(r.submittedAt!, tz));
  }
  for (const e of db.events) {
    if (set && !set.has(e.hostelId)) continue;
    if (inWindow(e.occurredAt, fromMs, toMs)) active.add(dateKeyInTz(e.occurredAt, tz));
  }
  for (const em of db.emergencyEvents ?? []) {
    if (set && !set.has(em.hostelId)) continue;
    if (inWindow(em.createdAt, fromMs, toMs)) active.add(dateKeyInTz(em.createdAt, tz));
  }
  const activeKeys = keys.filter((k) => active.has(k));
  return { totalDays: keys.length, activeDays: activeKeys.length, activeKeys };
}

/** Destinations that represent a visit to the student's home / hometown. */
const HOME_DESTINATION_RE = /(?:^|[^a-z])(home|hometown|native(?:\s+place)?|village)(?:[^a-z]|$)/i;

/**
 * True when an exit destination is a home / hometown / native-place visit
 * (e.g. "Home — Warangal", "Hometown — Nalgonda", "Native place — Karimnagar").
 */
export function isHomeDestination(destination: string | null | undefined): boolean {
  return HOME_DESTINATION_RE.test(destination ?? "");
}

export interface RepeatReasonCount {
  category: ReasonCategory;
  count: number;
}

export interface RepeatDestinationCount {
  destination: string;
  count: number;
}

export interface RepeatRequesterRow {
  studentId: string;
  hostelId: string;
  name: string;
  rollNo: string;
  hostelName: string;
  /** All exit requests (excluding drafts? no — every submitted request) in the range. */
  count: number;
  /** Requests whose destination is a home / hometown visit. */
  homeVisits: number;
  /** Requests that were flagged overdue (state OVERDUE or overdue flag set). */
  overdueCount: number;
  topCategory: ReasonCategory | null;
  categoryBreakdown: RepeatReasonCount[];
  topDestinations: RepeatDestinationCount[];
  latestReason: string;
  latestDestination: string;
  /** Distinct reasons given for home visits, most recent first. */
  homeReasons: string[];
  lastRequestAt: string;
}

export interface RepeatRequestersSummary {
  totalRequesters: number;
  repeatStudents: number;
  repeatRequests: number;
  repeatHomeVisits: number;
  top: RepeatRequesterRow[];
}

interface RepeatAggregate {
  count: number;
  homeVisits: number;
  overdue: number;
  categories: Map<ReasonCategory, number>;
  destinations: Map<string, number>;
  homeReasons: Map<string, string>;
  latestAt: string;
  latestMs: number;
  latestReason: string;
  latestDestination: string;
}

export function getRepeatRequesters(
  db: DemoDb,
  from: Date,
  to: Date,
  hostelIds?: string[],
  minRequests = 2,
  limit = 10,
): RepeatRequestersSummary {
  const set = hostelIds ? new Set(hostelIds) : null;
  const fromMs = from.getTime();
  const toMs = to.getTime();
  const aggs = new Map<string, RepeatAggregate>();
  for (const r of db.requests) {
    if (set && !set.has(r.hostelId)) continue;
    if (!inWindow(r.submittedAt, fromMs, toMs)) continue;
    const submittedAt = r.submittedAt ?? r.createdAt;
    const submittedMs = new Date(submittedAt).getTime();
    let agg = aggs.get(r.studentId);
    if (!agg) {
      agg = {
        count: 0,
        homeVisits: 0,
        overdue: 0,
        categories: new Map(),
        destinations: new Map(),
        homeReasons: new Map(),
        latestAt: submittedAt,
        latestMs: submittedMs,
        latestReason: "",
        latestDestination: "",
      };
      aggs.set(r.studentId, agg);
    }
    agg.count += 1;
    agg.categories.set(r.reasonCategory, (agg.categories.get(r.reasonCategory) ?? 0) + 1);
    const destination = (r.destination ?? "").trim() || "—";
    agg.destinations.set(destination, (agg.destinations.get(destination) ?? 0) + 1);
    if (isHomeDestination(destination)) {
      agg.homeVisits += 1;
      const reason = (r.reasonText ?? "").trim();
      if (reason) {
        const prev = agg.homeReasons.get(reason);
        if (!prev || submittedMs > new Date(prev).getTime()) agg.homeReasons.set(reason, submittedAt);
      }
    }
    if (r.state === "OVERDUE" || r.overdueFlaggedAt) agg.overdue += 1;
    if (submittedMs >= agg.latestMs) {
      agg.latestMs = submittedMs;
      agg.latestAt = submittedAt;
      agg.latestReason = (r.reasonText ?? "").trim() || "—";
      agg.latestDestination = destination;
    }
  }

  const rows: RepeatRequesterRow[] = [];
  let repeatStudents = 0;
  let repeatRequests = 0;
  let repeatHomeVisits = 0;
  for (const [studentId, agg] of aggs) {
    if (agg.count < minRequests) continue;
    repeatStudents += 1;
    repeatRequests += agg.count;
    repeatHomeVisits += agg.homeVisits;
    const student = db.students.find((s) => s.id === studentId);
    const profile = student ? db.profiles.find((p) => p.id === student.profileId) : undefined;
    const categoryBreakdown: RepeatReasonCount[] = Array.from(agg.categories.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category));
    const topDestinations: RepeatDestinationCount[] = Array.from(agg.destinations.entries())
      .map(([destination, count]) => ({ destination, count }))
      .sort((a, b) => b.count - a.count || a.destination.localeCompare(b.destination))
      .slice(0, 3);
    const homeReasons = Array.from(agg.homeReasons.entries())
      .sort((a, b) => new Date(b[1]).getTime() - new Date(a[1]).getTime() || a[0].localeCompare(b[0]))
      .map(([reason]) => reason);
    rows.push({
      studentId,
      hostelId: student?.hostelId ?? "",
      name: profile?.fullName ?? "Student",
      rollNo: student?.rollNo ?? "—",
      hostelName: db.hostels.find((h) => h.id === student?.hostelId)?.name ?? "—",
      count: agg.count,
      homeVisits: agg.homeVisits,
      overdueCount: agg.overdue,
      topCategory: categoryBreakdown[0]?.category ?? null,
      categoryBreakdown,
      topDestinations,
      latestReason: agg.latestReason,
      latestDestination: agg.latestDestination,
      homeReasons,
      lastRequestAt: agg.latestAt,
    });
  }
  rows.sort((a, b) => b.count - a.count || b.homeVisits - a.homeVisits || a.name.localeCompare(b.name));
  return {
    totalRequesters: aggs.size,
    repeatStudents,
    repeatRequests,
    repeatHomeVisits,
    top: rows.slice(0, limit),
  };
}

export interface DayBucket {
  days: number;
  requests: number;
  departures: number;
  returns: number;
  overdue: number;
}

export interface WeekdayWeekendSplit {
  weekday: DayBucket;
  weekend: DayBucket;
  weekdayRequestsPerDay: number;
  weekendRequestsPerDay: number;
}

export function getWeekdayWeekend(db: DemoDb, from: Date, to: Date, hostelIds?: string[]): WeekdayWeekendSplit {
  const tz = db.institution.timezone;
  const set = hostelIds ? new Set(hostelIds) : null;
  const fromMs = from.getTime();
  const toMs = to.getTime();
  const keys = eachDateKeyInRange({ fromKey: dateKeyInTz(from, tz), toKey: dateKeyInTz(to, tz) });
  const weekendKeys = new Set(
    keys.filter((key) => {
      const dow = new Date(`${key}T00:00:00Z`).getUTCDay();
      return dow === 0 || dow === 6;
    }),
  );
  const mk = (): DayBucket => ({ days: 0, requests: 0, departures: 0, returns: 0, overdue: 0 });
  const weekday = mk();
  const weekend = mk();
  for (const key of keys) {
    if (weekendKeys.has(key)) weekend.days += 1;
    else weekday.days += 1;
  }
  for (const r of db.requests) {
    if (set && !set.has(r.hostelId)) continue;
    if (!inWindow(r.submittedAt, fromMs, toMs)) continue;
    const bucket = weekendKeys.has(dateKeyInTz(r.submittedAt!, tz)) ? weekend : weekday;
    bucket.requests += 1;
  }
  for (const e of db.events) {
    if (set && !set.has(e.hostelId)) continue;
    if (!inWindow(e.occurredAt, fromMs, toMs)) continue;
    const bucket = weekendKeys.has(dateKeyInTz(e.occurredAt, tz)) ? weekend : weekday;
    if (e.type === "EXIT_VERIFIED") bucket.departures += 1;
    else if (e.type === "RETURN_VERIFIED") bucket.returns += 1;
    else if (e.type === "OVERDUE_FLAGGED") bucket.overdue += 1;
  }
  return {
    weekday,
    weekend,
    weekdayRequestsPerDay: weekday.days ? Math.round((weekday.requests / weekday.days) * 10) / 10 : 0,
    weekendRequestsPerDay: weekend.days ? Math.round((weekend.requests / weekend.days) * 10) / 10 : 0,
  };
}

export interface RoomPatternRow {
  roomId: string;
  roomNumber: string;
  hostelId: string;
  hostelName: string;
  students: number;
  requests: number;
  overdue: number;
}

export function getRoomPatterns(
  db: DemoDb,
  from: Date,
  to: Date,
  hostelIds?: string[],
  limit = 10,
): RoomPatternRow[] {
  const set = hostelIds ? new Set(hostelIds) : null;
  const fromMs = from.getTime();
  const toMs = to.getTime();
  const byRoom = new Map<string, { requests: number; overdue: number; students: Set<string> }>();
  for (const r of db.requests) {
    if (set && !set.has(r.hostelId)) continue;
    if (!inWindow(r.submittedAt, fromMs, toMs)) continue;
    const student = db.students.find((s) => s.id === r.studentId);
    if (!student?.roomId) continue;
    const entry = byRoom.get(student.roomId) ?? { requests: 0, overdue: 0, students: new Set<string>() };
    entry.requests += 1;
    if (r.overdueFlaggedAt || r.state === "OVERDUE") entry.overdue += 1;
    entry.students.add(student.id);
    byRoom.set(student.roomId, entry);
  }
  const rows: RoomPatternRow[] = [];
  for (const [roomId, entry] of byRoom) {
    const room = db.rooms.find((x) => x.id === roomId);
    if (!room) continue;
    if (set && !set.has(room.hostelId)) continue;
    rows.push({
      roomId,
      roomNumber: room.number,
      hostelId: room.hostelId,
      hostelName: db.hostels.find((h) => h.id === room.hostelId)?.name ?? "Hostel",
      students: entry.students.size,
      requests: entry.requests,
      overdue: entry.overdue,
    });
  }
  return rows.sort((a, b) => b.requests - a.requests || b.overdue - a.overdue || a.roomNumber.localeCompare(b.roomNumber)).slice(0, limit);
}

export interface DepartmentRangeRow {
  departmentId: string;
  code: string;
  name: string;
  students: number;
  requests: number;
  overdue: number;
}

export function getDepartmentRange(
  db: DemoDb,
  from: Date,
  to: Date,
  hostelIds?: string[],
): DepartmentRangeRow[] {
  const set = hostelIds ? new Set(hostelIds) : null;
  const fromMs = from.getTime();
  const toMs = to.getTime();
  return db.departments
    .map((dept) => {
      const students = db.students.filter(
        (s) => s.departmentId === dept.id && s.status === "active" && (!set || set.has(s.hostelId)),
      );
      const ids = new Set(students.map((s) => s.id));
      const reqs = db.requests.filter(
        (r) => ids.has(r.studentId) && inWindow(r.submittedAt, fromMs, toMs),
      );
      return {
        departmentId: dept.id,
        code: dept.code,
        name: dept.name,
        students: students.length,
        requests: reqs.length,
        overdue: reqs.filter((r) => !!r.overdueFlaggedAt || r.state === "OVERDUE").length,
      };
    })
    .filter((row) => row.students > 0 || row.requests > 0)
    .sort((a, b) => b.requests - a.requests || a.name.localeCompare(b.name));
}

/** Emergency counts by type for a date range. */
export function getEmergencyTypeDistribution(
  db: DemoDb,
  from: Date,
  to: Date,
  hostelIds?: string[],
): { type: EmergencyType; count: number }[] {
  const set = hostelIds ? new Set(hostelIds) : null;
  const fromMs = from.getTime();
  const toMs = to.getTime();
  const counts = new Map<EmergencyType, number>();
  for (const ev of db.emergencyEvents ?? []) {
    if (set && !set.has(ev.hostelId)) continue;
    if (!inWindow(ev.createdAt, fromMs, toMs)) continue;
    counts.set(ev.type, (counts.get(ev.type) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count);
}
