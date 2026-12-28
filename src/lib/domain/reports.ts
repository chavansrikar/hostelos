import {
  addDaysToDateKey,
  dateKeyInTz,
  formatDate,
  formatDateTime,
  minutesBetween,
  startOfZonedDayUtc,
} from "./time";
import {
  ACADEMIC_CATEGORIES,
  type AcademicSubcategory,
  type DemoDb,
  type EmergencyType,
  type ReasonCategory,
} from "./types";
import { formatRangeSpan, resolveDateRange, type DateRange } from "./ranges";
import { computeHistoricalStats } from "./analytics";
import { toCsv } from "./csv";
import { buildReportPdf } from "./pdf";

export type ReportPeriod = "daily" | "weekly" | "monthly";

export interface ReportRange {
  period: ReportPeriod;
  from: Date;
  to: Date;
  label: string;
}

export interface ReportRow {
  hostelId: string;
  hostel: string;
  code: string;
  students: number;
  requests: number;
  approved: number;
  rejected: number;
  departures: number;
  returns: number;
  overdueFlags: number;
  avgApprovalMinutes: number;
}

export interface ReportResult {
  period: ReportPeriod;
  rangeLabel: string;
  fromIso: string;
  toIso: string;
  generatedAt: string;
  rows: ReportRow[];
  totals: Omit<ReportRow, "hostelId" | "hostel" | "code">;
  insights: string[];
}

/** Timezone-aware reporting window ending at the end of "today" in the institution timezone. */
export function reportRange(period: ReportPeriod, now: Date, timeZone: string): ReportRange {
  const todayKey = dateKeyInTz(now, timeZone);
  const days = period === "daily" ? 1 : period === "weekly" ? 7 : 30;
  const startKey = addDaysToDateKey(todayKey, -(days - 1));
  const from = startOfZonedDayUtc(`${startKey}T12:00:00Z`, timeZone);
  const todayStart = startOfZonedDayUtc(now, timeZone);
  const to = new Date(todayStart.getTime() + 24 * 3600 * 1000 - 1);
  const fromLabel = formatDate(from, timeZone, "en", { year: false });
  const toLabel = formatDate(now, timeZone, "en");
  const label = period === "daily" ? toLabel : `${fromLabel} – ${toLabel}`;
  return { period, from, to, label };
}

export function buildReport(
  db: DemoDb,
  period: ReportPeriod,
  now: Date,
  hostelIds?: string[],
): ReportResult {
  const tz = db.institution.timezone;
  const range = reportRange(period, now, tz);
  const fromMs = range.from.getTime();
  const toMs = range.to.getTime();
  const inRange = (iso: string | null) => {
    if (!iso) return false;
    const t = new Date(iso).getTime();
    return t >= fromMs && t <= toMs;
  };
  const set = hostelIds ? new Set(hostelIds) : null;
  const hostels = db.hostels.filter((h) => (!set || set.has(h.id)) && (h.status === "active" || set?.has(h.id)));

  const rows: ReportRow[] = hostels.map((hostel) => {
    const students = db.students.filter((s) => s.hostelId === hostel.id && s.status === "active").length;
    const reqs = db.requests.filter((r) => r.hostelId === hostel.id);
    const evs = db.events.filter((e) => e.hostelId === hostel.id);
    const requests = reqs.filter((r) => inRange(r.submittedAt)).length;
    const decidedInRange = reqs.filter((r) => inRange(r.decidedAt));
    const approved = decidedInRange.filter((r) => r.state !== "REJECTED").length;
    const rejected = decidedInRange.filter((r) => r.state === "REJECTED").length;
    let totalMinutes = 0;
    let timed = 0;
    for (const r of decidedInRange) {
      if (r.submittedAt && r.decidedAt) {
        totalMinutes += Math.max(0, minutesBetween(r.submittedAt, r.decidedAt));
        timed += 1;
      }
    }
    return {
      hostelId: hostel.id,
      hostel: hostel.name,
      code: hostel.code,
      students,
      requests,
      approved,
      rejected,
      departures: evs.filter((e) => e.type === "EXIT_VERIFIED" && inRange(e.occurredAt)).length,
      returns: evs.filter((e) => e.type === "RETURN_VERIFIED" && inRange(e.occurredAt)).length,
      overdueFlags: evs.filter((e) => e.type === "OVERDUE_FLAGGED" && inRange(e.occurredAt)).length,
      avgApprovalMinutes: timed ? Math.round(totalMinutes / timed) : 0,
    };
  });

  const decided = rows.reduce((s, r) => s + r.approved + r.rejected, 0);
  const weighted = rows.reduce((s, r) => s + r.avgApprovalMinutes * (r.approved + r.rejected), 0);
  const totals = {
    students: rows.reduce((s, r) => s + r.students, 0),
    requests: rows.reduce((s, r) => s + r.requests, 0),
    approved: rows.reduce((s, r) => s + r.approved, 0),
    rejected: rows.reduce((s, r) => s + r.rejected, 0),
    departures: rows.reduce((s, r) => s + r.departures, 0),
    returns: rows.reduce((s, r) => s + r.returns, 0),
    overdueFlags: rows.reduce((s, r) => s + r.overdueFlags, 0),
    avgApprovalMinutes: decided ? Math.round(weighted / decided) : 0,
  };

  const insights: string[] = [];
  if (rows.length > 0) {
    const busiest = [...rows].sort((a, b) => b.requests - a.requests)[0];
    if (busiest.requests > 0) {
      insights.push(`${busiest.hostel} recorded the most exit requests (${busiest.requests}).`);
    }
    const mostOverdue = [...rows].sort((a, b) => b.overdueFlags - a.overdueFlags)[0];
    if (mostOverdue.overdueFlags > 0) {
      insights.push(
        `${mostOverdue.hostel} had the most overdue flags (${mostOverdue.overdueFlags}). Follow up with the warden.`,
      );
    }
  }
  if (totals.requests > 0) {
    const rate = Math.round((totals.approved / (totals.approved + totals.rejected || 1)) * 100);
    insights.push(
      `Overall approval rate is ${rate}% with an average decision time of ${totals.avgApprovalMinutes} minutes.`,
    );
  }
  if (insights.length === 0) insights.push("No hostel activity was recorded in this period.");

  return {
    period,
    rangeLabel: range.label,
    fromIso: range.from.toISOString(),
    toIso: range.to.toISOString(),
    generatedAt: now.toISOString(),
    rows,
    totals,
    insights,
  };
}

export function reportToCsvColumns(): { key: keyof ReportRow; label: string }[] {
  return [
    { key: "hostel", label: "Hostel" },
    { key: "code", label: "Code" },
    { key: "students", label: "Students" },
    { key: "requests", label: "Requests" },
    { key: "approved", label: "Approved" },
    { key: "rejected", label: "Rejected" },
    { key: "departures", label: "Departures verified" },
    { key: "returns", label: "Returns verified" },
    { key: "overdueFlags", label: "Overdue flags" },
    { key: "avgApprovalMinutes", label: "Avg approval (min)" },
  ];
}

// ───────────────────────────── Extended report suite ─────────────────────────────

export type ReportKind =
  | "daily"
  | "weekly"
  | "monthly"
  | "student"
  | "room"
  | "warden"
  | "overdue"
  | "academic"
  | "emergency";

export const REPORT_KINDS: ReportKind[] = [
  "daily",
  "weekly",
  "monthly",
  "student",
  "room",
  "warden",
  "overdue",
  "academic",
  "emergency",
];

export type ReportRowValue = string | number | null;
export type GenericReportRow = Record<string, ReportRowValue>;

export interface GenericReport {
  kind: ReportKind;
  title: string;
  subtitle: string;
  fromIso: string;
  toIso: string;
  rangeLabel: string;
  generatedAt: string;
  timezone: string;
  columns: { key: string; label: string }[];
  rows: GenericReportRow[];
  totals: Record<string, string | number>;
  categoryDistribution: { category: string; count: number; pct: number }[];
  observations: string[];
}

export interface GenericReportRequest {
  kind: ReportKind;
  range: DateRange;
  hostelIds?: string[];
  now?: Date;
}

export const REPORT_KIND_TITLES: Record<ReportKind, string> = {
  daily: "Daily operational report",
  weekly: "Weekly operational report",
  monthly: "Monthly operational report",
  student: "Student-wise report",
  room: "Room-wise report",
  warden: "Warden operational report",
  overdue: "Overdue report",
  academic: "Academic report",
  emergency: "Emergency report",
};

const REASON_LABELS: Record<ReasonCategory, string> = {
  medical: "Medical",
  personal: "Personal",
  family: "Family",
  shopping: "Shopping",
  academic: "Academic",
  official: "Official work",
  college: "College work",
  library: "Library",
  lab: "Lab",
  exam: "Exam",
  other: "Other",
};

/** Default date range for a report kind when the caller does not supply one. */
export function reportKindRange(kind: ReportKind, now: Date, tz: string): DateRange {
  switch (kind) {
    case "daily":
      return resolveDateRange("today", now, tz);
    case "weekly":
      return resolveDateRange("last7", now, tz);
    case "monthly":
      return resolveDateRange("current_month", now, tz);
    default:
      return resolveDateRange("last30", now, tz);
  }
}

function inWindowIso(iso: string | null | undefined, fromMs: number, toMs: number): boolean {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  return t >= fromMs && t <= toMs;
}

function fmtIso(iso: string | null | undefined, tz: string): string {
  if (!iso) return "—";
  return formatDateTime(iso, tz, "en", { year: false });
}

function distribute(counts: Map<string, number>): { category: string; count: number; pct: number }[] {
  let total = 0;
  for (const n of counts.values()) total += n;
  return [...counts.entries()]
    .map(([category, count]) => ({ category, count, pct: total ? Math.round((count / total) * 100) : 0 }))
    .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category));
}

export function buildGenericReport(db: DemoDb, req: GenericReportRequest): GenericReport {
  const tz = db.institution.timezone;
  const { kind, range, hostelIds } = req;
  const now = req.now ?? new Date();
  const fromMs = range.from.getTime();
  const toMs = range.to.getTime();
  const set = hostelIds ? new Set(hostelIds) : null;
  const scoped = (hostelId: string) => !set || set.has(hostelId);
  const hostels = db.hostels.filter((h) => scoped(h.id));
  const requests = db.requests.filter((r) => scoped(r.hostelId));
  const events = db.events.filter((e) => scoped(e.hostelId));
  const emergencies = (db.emergencyEvents ?? []).filter((e) => scoped(e.hostelId));
  const submitted = requests.filter((r) => inWindowIso(r.submittedAt, fromMs, toMs));
  const studentOf = (studentId: string) => db.students.find((s) => s.id === studentId) ?? null;
  const profileOfStudent = (studentId: string) => {
    const s = studentOf(studentId);
    return s ? db.profiles.find((p) => p.id === s.profileId) ?? null : null;
  };
  const nameOfStudent = (studentId: string) => profileOfStudent(studentId)?.fullName ?? "Student";
  const rollOf = (studentId: string) => studentOf(studentId)?.rollNo ?? "—";
  const roomOf = (studentId: string): string => {
    const s = studentOf(studentId);
    if (!s?.roomId) return "Unassigned";
    return db.rooms.find((r) => r.id === s.roomId)?.number ?? "Unassigned";
  };
  const deptOf = (studentId: string): string => {
    const s = studentOf(studentId);
    return s ? db.departments.find((d) => d.id === s.departmentId)?.name ?? "—" : "—";
  };
  const hostelOf = (hostelId: string) => db.hostels.find((h) => h.id === hostelId)?.name ?? "Hostel";

  let columns: { key: string; label: string }[] = [];
  let rows: GenericReportRow[] = [];
  let totals: Record<string, string | number> = {};
  let categoryDistribution: { category: string; count: number; pct: number }[] = [];
  const extraObservations: string[] = [];

  const reasonCounts = () => {
    const counts = new Map<string, number>();
    for (const r of submitted) counts.set(r.reasonCategory, (counts.get(r.reasonCategory) ?? 0) + 1);
    return counts;
  };

  const operational = () => {
    columns = [
      { key: "hostel", label: "Hostel" },
      { key: "code", label: "Code" },
      { key: "students", label: "Students" },
      { key: "requests", label: "Requests" },
      { key: "approved", label: "Approved" },
      { key: "rejected", label: "Rejected" },
      { key: "departures", label: "Departures verified" },
      { key: "returns", label: "Returns verified" },
      { key: "overdueFlags", label: "Overdue flags" },
      { key: "avgApprovalMinutes", label: "Avg approval (min)" },
    ];
    const built = hostels.map((h) => {
      const reqs = requests.filter((r) => r.hostelId === h.id);
      const evs = events.filter((e) => e.hostelId === h.id);
      const decided = reqs.filter((r) => inWindowIso(r.decidedAt, fromMs, toMs));
      const approved = decided.filter((r) => r.state !== "REJECTED").length;
      const rejected = decided.length - approved;
      const timed = decided.filter((r) => !!r.submittedAt && !!r.decidedAt);
      const avgApprovalMinutes = timed.length
        ? Math.round(
            timed.reduce((s, r) => s + Math.max(0, minutesBetween(r.submittedAt!, r.decidedAt!)), 0) / timed.length,
          )
        : 0;
      return {
        hostelId: h.id,
        hostel: h.name,
        code: h.code,
        students: db.students.filter((s) => s.hostelId === h.id && s.status === "active").length,
        requests: reqs.filter((r) => inWindowIso(r.submittedAt, fromMs, toMs)).length,
        approved,
        rejected,
        departures: evs.filter((e) => e.type === "EXIT_VERIFIED" && inWindowIso(e.occurredAt, fromMs, toMs)).length,
        returns: evs.filter((e) => e.type === "RETURN_VERIFIED" && inWindowIso(e.occurredAt, fromMs, toMs)).length,
        overdueFlags: evs.filter((e) => e.type === "OVERDUE_FLAGGED" && inWindowIso(e.occurredAt, fromMs, toMs)).length,
        avgApprovalMinutes,
      };
    });
    rows = built.map(({ hostelId: _hostelId, ...row }) => row);
    const decidedTotal = built.reduce((s, r) => s + r.approved + r.rejected, 0);
    totals = {
      students: built.reduce((s, r) => s + r.students, 0),
      requests: built.reduce((s, r) => s + r.requests, 0),
      approved: built.reduce((s, r) => s + r.approved, 0),
      rejected: built.reduce((s, r) => s + r.rejected, 0),
      departures: built.reduce((s, r) => s + r.departures, 0),
      returns: built.reduce((s, r) => s + r.returns, 0),
      overdueFlags: built.reduce((s, r) => s + r.overdueFlags, 0),
      avgApprovalMinutes: decidedTotal
        ? Math.round(built.reduce((s, r) => s + r.avgApprovalMinutes * (r.approved + r.rejected), 0) / decidedTotal)
        : 0,
    };
    categoryDistribution = distribute(reasonCounts());
  };

  switch (kind) {
    case "daily":
    case "weekly":
    case "monthly":
      operational();
      break;

    case "student": {
      columns = [
        { key: "student", label: "Student" },
        { key: "rollNo", label: "Roll no" },
        { key: "hostel", label: "Hostel" },
        { key: "room", label: "Room" },
        { key: "department", label: "Department" },
        { key: "requests", label: "Requests" },
        { key: "approved", label: "Approved" },
        { key: "rejected", label: "Rejected" },
        { key: "departures", label: "Departures" },
        { key: "returns", label: "Returns" },
        { key: "overdueFlags", label: "Overdue flags" },
        { key: "lateReturns", label: "Late returns" },
        { key: "lastRequestAt", label: "Last request" },
      ];
      const byStudent = new Map<string, typeof submitted>();
      for (const r of submitted) {
        const list = byStudent.get(r.studentId) ?? [];
        list.push(r);
        byStudent.set(r.studentId, list);
      }
      const built = [...byStudent.entries()].map(([studentId, reqs]) => {
        const decided = reqs.filter((r) => !!r.decidedAt);
        const approved = decided.filter((r) => r.state !== "REJECTED").length;
        const studentEvents = events.filter(
          (e) => e.studentId === studentId && inWindowIso(e.occurredAt, fromMs, toMs),
        );
        const lateReturns = reqs.filter(
          (r) =>
            r.state === "RETURNED" &&
            inWindowIso(r.returnedAt, fromMs, toMs) &&
            (!!r.overdueFlaggedAt || new Date(r.returnedAt!).getTime() > new Date(r.expectedReturnAt).getTime()),
        ).length;
        const lastRequestAt = reqs
          .map((r) => r.submittedAt ?? "")
          .sort()
          .at(-1);
        return {
          student: nameOfStudent(studentId),
          rollNo: rollOf(studentId),
          hostel: hostelOf(studentOf(studentId)?.hostelId ?? reqs[0].hostelId),
          room: roomOf(studentId),
          department: deptOf(studentId),
          requests: reqs.length,
          approved,
          rejected: decided.length - approved,
          departures: studentEvents.filter((e) => e.type === "EXIT_VERIFIED").length,
          returns: studentEvents.filter((e) => e.type === "RETURN_VERIFIED").length,
          overdueFlags: studentEvents.filter((e) => e.type === "OVERDUE_FLAGGED").length,
          lateReturns,
          lastRequestAt: fmtIso(lastRequestAt, tz),
        };
      });
      built.sort((a, b) => Number(b.requests) - Number(a.requests) || String(a.student).localeCompare(String(b.student)));
      rows = built;
      for (const key of ["requests", "approved", "rejected", "departures", "returns", "overdueFlags", "lateReturns"] as const) {
        totals[key] = built.reduce((s, r) => s + Number(r[key]), 0);
      }
      categoryDistribution = distribute(reasonCounts());
      extraObservations.push(
        `${built.length} student(s) submitted requests in this range; top: ${
          built[0] ? `${built[0].student} (${built[0].requests} request(s))` : "none"
        }.`,
      );
      break;
    }

    case "room": {
      columns = [
        { key: "hostel", label: "Hostel" },
        { key: "room", label: "Room" },
        { key: "students", label: "Students" },
        { key: "requests", label: "Requests" },
        { key: "departures", label: "Departures" },
        { key: "returns", label: "Returns" },
        { key: "overdueFlags", label: "Overdue flags" },
      ];
      const agg = new Map<
        string,
        { hostel: string; room: string; students: Set<string>; requests: number; departures: number; returns: number; overdueFlags: number }
      >();
      const keyFor = (hostelId: string, roomNumber: string) => `${hostelId}::${roomNumber}`;
      const ensure = (hostelId: string, roomNumber: string) => {
        const key = keyFor(hostelId, roomNumber);
        let entry = agg.get(key);
        if (!entry) {
          entry = { hostel: hostelOf(hostelId), room: roomNumber, students: new Set(), requests: 0, departures: 0, returns: 0, overdueFlags: 0 };
          agg.set(key, entry);
        }
        return entry;
      };
      for (const r of submitted) {
        const student = studentOf(r.studentId);
        const roomNumber = roomOf(r.studentId);
        const entry = ensure(student?.hostelId ?? r.hostelId, roomNumber);
        entry.requests += 1;
        entry.students.add(r.studentId);
        if (inWindowIso(r.overdueFlaggedAt, fromMs, toMs)) entry.overdueFlags += 1;
      }
      for (const e of events) {
        if (e.type !== "EXIT_VERIFIED" && e.type !== "RETURN_VERIFIED") continue;
        if (!inWindowIso(e.occurredAt, fromMs, toMs)) continue;
        const student = studentOf(e.studentId);
        const entry = ensure(student?.hostelId ?? e.hostelId, roomOf(e.studentId));
        if (e.type === "EXIT_VERIFIED") entry.departures += 1;
        else entry.returns += 1;
      }
      const built = [...agg.values()]
        .map((v) => ({
          hostel: v.hostel,
          room: v.room,
          students: v.students.size,
          requests: v.requests,
          departures: v.departures,
          returns: v.returns,
          overdueFlags: v.overdueFlags,
        }))
        .sort((a, b) => b.requests - a.requests || b.overdueFlags - a.overdueFlags || a.room.localeCompare(b.room));
      rows = built;
      for (const key of ["requests", "departures", "returns", "overdueFlags"] as const) {
        totals[key] = built.reduce((s, r) => s + r[key], 0);
      }
      categoryDistribution = distribute(reasonCounts());
      extraObservations.push(
        `${built.length} room(s) had activity; highest: ${
          built[0] ? `${built[0].room} (${built[0].requests} request(s))` : "none"
        }.`,
      );
      break;
    }

    case "warden": {
      columns = [
        { key: "warden", label: "Warden" },
        { key: "hostels", label: "Hostels" },
        { key: "decisions", label: "Decisions" },
        { key: "approvals", label: "Approvals" },
        { key: "rejections", label: "Rejections" },
        { key: "avgResponseMinutes", label: "Avg response (min)" },
        { key: "exitsVerified", label: "Exits verified" },
        { key: "returnsVerified", label: "Returns verified" },
        { key: "pendingNow", label: "Pending now" },
      ];
      const scopedWardens = db.wardens.filter(
        (w) => w.status === "active" && (!set || w.hostelIds.some((id) => scoped(id))),
      );
      const built = scopedWardens.map((w) => {
        const profile = db.profiles.find((p) => p.id === w.profileId);
        const assigned = w.hostelIds.filter((id) => scoped(id));
        const decided = requests.filter(
          (r) => r.decidedBy === w.profileId && inWindowIso(r.decidedAt, fromMs, toMs) && assigned.includes(r.hostelId),
        );
        const approvals = decided.filter((r) => r.state !== "REJECTED").length;
        const timed = decided.filter((r) => !!r.submittedAt && !!r.decidedAt);
        const avgResponseMinutes = timed.length
          ? Math.round(
              timed.reduce((s, r) => s + Math.max(0, minutesBetween(r.submittedAt!, r.decidedAt!)), 0) / timed.length,
            )
          : 0;
        const verified = events.filter(
          (e) => e.actorProfileId === w.profileId && inWindowIso(e.occurredAt, fromMs, toMs),
        );
        const pendingNow = requests.filter((r) => r.state === "PENDING" && assigned.includes(r.hostelId)).length;
        return {
          warden: profile?.fullName ?? "Warden",
          hostels: assigned.map((id) => hostelOf(id)).join(", "),
          decisions: decided.length,
          approvals,
          rejections: decided.length - approvals,
          avgResponseMinutes,
          exitsVerified: verified.filter((e) => e.type === "EXIT_VERIFIED").length,
          returnsVerified: verified.filter((e) => e.type === "RETURN_VERIFIED").length,
          pendingNow,
        };
      });
      built.sort((a, b) => b.decisions - a.decisions || a.warden.localeCompare(b.warden));
      rows = built;
      const totalDecisions = built.reduce((s, r) => s + r.decisions, 0);
      totals = {
        decisions: totalDecisions,
        approvals: built.reduce((s, r) => s + r.approvals, 0),
        rejections: built.reduce((s, r) => s + r.rejections, 0),
        avgResponseMinutes: totalDecisions
          ? Math.round(built.reduce((s, r) => s + r.avgResponseMinutes * r.decisions, 0) / totalDecisions)
          : 0,
        exitsVerified: built.reduce((s, r) => s + r.exitsVerified, 0),
        returnsVerified: built.reduce((s, r) => s + r.returnsVerified, 0),
        pendingNow: built.reduce((s, r) => s + r.pendingNow, 0),
      };
      categoryDistribution = distribute(reasonCounts());
      extraObservations.push(
        `${built.length} active warden(s); ${totalDecisions} decision(s) recorded in range; ${
          totals.pendingNow
        } request(s) pending now.`,
      );
      break;
    }

    case "overdue": {
      columns = [
        { key: "student", label: "Student" },
        { key: "rollNo", label: "Roll no" },
        { key: "hostel", label: "Hostel" },
        { key: "room", label: "Room" },
        { key: "destination", label: "Destination" },
        { key: "reason", label: "Reason category" },
        { key: "expectedReturnAt", label: "Expected return" },
        { key: "overdueFlaggedAt", label: "Overdue flagged" },
        { key: "returnedAt", label: "Returned" },
        { key: "delayMinutes", label: "Delay (min)" },
        { key: "status", label: "Status" },
      ];
      const overdueReqs = requests
        .filter(
          (r) =>
            inWindowIso(r.overdueFlaggedAt, fromMs, toMs) ||
            (r.state === "OVERDUE" && inWindowIso(r.expectedReturnAt, fromMs, toMs)),
        )
        .sort((a, b) => (b.overdueFlaggedAt ?? "").localeCompare(a.overdueFlaggedAt ?? ""));
      rows = overdueReqs.map((r) => {
        const delayMinutes = r.returnedAt
          ? Math.max(0, minutesBetween(r.expectedReturnAt, r.returnedAt))
          : r.state === "OVERDUE"
            ? Math.max(0, Math.floor((now.getTime() - new Date(r.expectedReturnAt).getTime()) / 60000))
            : 0;
        const late = !!r.overdueFlaggedAt || new Date(r.returnedAt ?? now.toISOString()).getTime() > new Date(r.expectedReturnAt).getTime();
        return {
          student: nameOfStudent(r.studentId),
          rollNo: rollOf(r.studentId),
          hostel: hostelOf(r.hostelId),
          room: roomOf(r.studentId),
          destination: r.destination,
          reason: REASON_LABELS[r.reasonCategory],
          expectedReturnAt: fmtIso(r.expectedReturnAt, tz),
          overdueFlaggedAt: fmtIso(r.overdueFlaggedAt, tz),
          returnedAt: fmtIso(r.returnedAt, tz),
          delayMinutes,
          status: r.state === "OVERDUE" ? "Outstanding" : r.state === "RETURNED" ? (late ? "Returned late" : "Returned") : r.state,
        };
      });
      const outstanding = rows.filter((r) => r.status === "Outstanding").length;
      totals = {
        records: rows.length,
        outstanding,
        delayMinutes: rows.reduce((s, r) => s + Number(r.delayMinutes), 0),
      };
      categoryDistribution = distribute(reasonCounts());
      extraObservations.push(
        `${rows.length} overdue record(s) listed; ${outstanding} still outstanding at generation time.`,
      );
      break;
    }

    case "academic": {
      columns = [
        { key: "student", label: "Student" },
        { key: "rollNo", label: "Roll no" },
        { key: "hostel", label: "Hostel" },
        { key: "room", label: "Room" },
        { key: "category", label: "Category" },
        { key: "subcategory", label: "Academic sub-category" },
        { key: "destination", label: "Destination" },
        { key: "reason", label: "Reason" },
        { key: "submittedAt", label: "Submitted" },
        { key: "state", label: "State" },
      ];
      const academicReqs = submitted
        .filter((r) => ACADEMIC_CATEGORIES.includes(r.reasonCategory))
        .sort((a, b) => (b.submittedAt ?? "").localeCompare(a.submittedAt ?? ""));
      rows = academicReqs.map((r) => ({
        student: nameOfStudent(r.studentId),
        rollNo: rollOf(r.studentId),
        hostel: hostelOf(r.hostelId),
        room: roomOf(r.studentId),
        category: REASON_LABELS[r.reasonCategory],
        subcategory: r.academicSubcategory ?? "Not specified",
        destination: r.destination,
        reason: r.reasonText,
        submittedAt: fmtIso(r.submittedAt, tz),
        state: r.state,
      }));
      const subCounts = new Map<string, number>();
      for (const r of academicReqs) {
        const key = r.academicSubcategory ?? "not_specified";
        subCounts.set(key, (subCounts.get(key) ?? 0) + 1);
      }
      categoryDistribution = distribute(subCounts);
      totals = {
        requests: rows.length,
        students: new Set(academicReqs.map((r) => r.studentId)).size,
        completed: academicReqs.filter((r) => r.state === "RETURNED").length,
        active: academicReqs.filter((r) => !["RETURNED", "REJECTED", "CANCELLED"].includes(r.state)).length,
      };
      extraObservations.push(
        `${rows.length} academic request(s) across ${new Set(academicReqs.map((r) => r.studentId)).size} student(s); ${
          categoryDistribution[0]
            ? `top sub-category ${categoryDistribution[0].category} (${categoryDistribution[0].count})`
            : "no sub-categories recorded"
        }.`,
      );
      break;
    }

    case "emergency": {
      columns = [
        { key: "student", label: "Student" },
        { key: "rollNo", label: "Roll no" },
        { key: "hostel", label: "Hostel" },
        { key: "room", label: "Room" },
        { key: "type", label: "Type" },
        { key: "status", label: "Status" },
        { key: "createdAt", label: "Reported" },
        { key: "acknowledgedAt", label: "Acknowledged" },
        { key: "acknowledgedBy", label: "Acknowledged by" },
        { key: "resolvedAt", label: "Resolved" },
        { key: "resolvedBy", label: "Resolved by" },
        { key: "minutesToAck", label: "Ack (min)" },
        { key: "minutesToResolve", label: "Resolve (min)" },
        { key: "escalated", label: "Escalated" },
      ];
      const list = emergencies
        .filter((e) => inWindowIso(e.createdAt, fromMs, toMs))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const personName = (profileId: string | null) =>
        profileId ? db.profiles.find((p) => p.id === profileId)?.fullName ?? "—" : "—";
      rows = list.map((e) => ({
        student: nameOfStudent(e.studentId),
        rollNo: rollOf(e.studentId),
        hostel: hostelOf(e.hostelId),
        room: roomOf(e.studentId),
        type: e.type,
        status: e.status,
        createdAt: fmtIso(e.createdAt, tz),
        acknowledgedAt: fmtIso(e.acknowledgedAt, tz),
        acknowledgedBy: personName(e.acknowledgedBy),
        resolvedAt: fmtIso(e.resolvedAt, tz),
        resolvedBy: personName(e.resolvedBy),
        minutesToAck: e.acknowledgedAt
          ? Math.max(0, minutesBetween(e.createdAt, e.acknowledgedAt))
          : null,
        minutesToResolve: e.resolvedAt ? Math.max(0, minutesBetween(e.createdAt, e.resolvedAt)) : null,
        escalated: e.escalatedAt ? "Yes" : "No",
      }));
      const typeCounts = new Map<string, number>();
      for (const e of list) typeCounts.set(e.type, (typeCounts.get(e.type) ?? 0) + 1);
      categoryDistribution = distribute(typeCounts);
      const resolved = list.filter((e) => e.status === "resolved").length;
      const acknowledged = list.filter((e) => e.status === "acknowledged").length;
      const escalated = list.filter((e) => !!e.escalatedAt).length;
      totals = {
        reported: rows.length,
        open: list.length - resolved - acknowledged,
        acknowledged,
        resolved,
        escalated,
      };
      extraObservations.push(
        `${rows.length} emergency report(s) in range: ${resolved} resolved, ${acknowledged} acknowledged, ${
          list.length - resolved - acknowledged
        } open; ${escalated} escalated.`,
      );
      break;
    }
  }

  const stats = computeHistoricalStats(db, range.from, range.to, hostelIds);
  const topCategory = categoryDistribution[0];
  const observations = [
    `Range: ${formatRangeSpan(range.fromKey, range.toKey, tz)} (${tz}).`,
    `Requests: ${stats.requests} from ${stats.uniqueStudents} student(s); verified departures: ${stats.departures}; verified returns: ${stats.returns}; overdue flags: ${stats.overdueFlags}.`,
    `Decisions: ${stats.approved} approved, ${stats.rejected} rejected (${stats.approvalRatePct}% approval rate; average ${stats.avgApprovalMinutes} min).`,
    `Late returns: ${stats.lateReturns} of ${stats.returnedTrips} (${stats.lateReturnPct}%); average delay ${stats.avgReturnDelayMinutes} min. Academic share: ${stats.academicPct}%.`,
    `Average time outside: ${stats.avgTimeOutsideMinutes} min across ${stats.completedTrips} completed trip(s). Emergencies reported: ${stats.emergenciesReported}; resolved: ${stats.emergenciesResolved}.`,
  ];
  if (topCategory) {
    observations.push(`Top distribution bucket: ${topCategory.category} (${topCategory.count}, ${topCategory.pct}%).`);
  }
  if (stats.requests === 0 && kind !== "emergency") {
    observations.push("No exit-request activity was recorded in this range.");
  }
  observations.push(...extraObservations);

  return {
    kind,
    title: REPORT_KIND_TITLES[kind],
    subtitle: `${db.institution.name} · ${formatRangeSpan(range.fromKey, range.toKey, tz)}`,
    fromIso: range.from.toISOString(),
    toIso: range.to.toISOString(),
    rangeLabel: formatRangeSpan(range.fromKey, range.toKey, tz),
    generatedAt: now.toISOString(),
    timezone: tz,
    columns,
    rows,
    totals,
    categoryDistribution,
    observations,
  };
}

export function genericReportToCsv(report: GenericReport): string {
  return toCsv<GenericReportRow>(report.columns, report.rows);
}

export function genericReportToPdf(report: GenericReport): string {
  return buildReportPdf({
    title: `HOSTELOS — ${report.title}`,
    subtitle: report.subtitle,
    generatedAt: report.generatedAt,
    columns: report.columns,
    rows: report.rows,
    totals: report.totals,
    categoryDistribution: report.categoryDistribution,
    observations: report.observations,
  });
}
