import {
  addDaysToDateKey,
  dateKeyInTz,
  formatDate,
  formatDateTime,
  minutesBetween,
  startOfZonedDayUtc,
} from "./time";
import { ACADEMIC_CATEGORIES, type DemoDb, type Language } from "./types";
import { formatRangeSpan, resolveDateRange, type DateRange } from "./ranges";
import { computeHistoricalStats } from "./analytics";
import { toCsv } from "./csv";
import { buildReportPdf } from "./pdf";
import {
  distributionLabel,
  hasTranslationKey,
  reasonLabel,
  translator,
  type TranslationKey,
  type TFunction,
} from "@/i18n";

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
export function reportRange(
  period: ReportPeriod,
  now: Date,
  timeZone: string,
  lang: Language = "en",
): ReportRange {
  const todayKey = dateKeyInTz(now, timeZone);
  const days = period === "daily" ? 1 : period === "weekly" ? 7 : 30;
  const startKey = addDaysToDateKey(todayKey, -(days - 1));
  const from = startOfZonedDayUtc(`${startKey}T12:00:00Z`, timeZone);
  const todayStart = startOfZonedDayUtc(now, timeZone);
  const to = new Date(todayStart.getTime() + 24 * 3600 * 1000 - 1);
  const fromLabel = formatDate(from, timeZone, lang, { year: false });
  const toLabel = formatDate(now, timeZone, lang);
  const label = period === "daily" ? toLabel : `${fromLabel} – ${toLabel}`;
  return { period, from, to, label };
}

export function buildReport(
  db: DemoDb,
  period: ReportPeriod,
  now: Date,
  hostelIds?: string[],
  t: TFunction = translator("en"),
  lang: Language = "en",
): ReportResult {
  const tz = db.institution.timezone;
  const range = reportRange(period, now, tz, lang);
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
      insights.push(t("report.insight.busiest", { hostel: busiest.hostel, count: busiest.requests }));
    }
    const mostOverdue = [...rows].sort((a, b) => b.overdueFlags - a.overdueFlags)[0];
    if (mostOverdue.overdueFlags > 0) {
      insights.push(t("report.insight.overdue", { hostel: mostOverdue.hostel, count: mostOverdue.overdueFlags }));
    }
  }
  if (totals.requests > 0) {
    const rate = Math.round((totals.approved / (totals.approved + totals.rejected || 1)) * 100);
    insights.push(
      t("report.insight.approval", { rate, minutes: totals.avgApprovalMinutes }),
    );
  }
  if (insights.length === 0) insights.push(t("report.insight.none"));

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

export function reportToCsvColumns(
  t: TFunction = translator("en"),
): { key: keyof ReportRow; label: string }[] {
  return [
    { key: "hostel", label: t("report.col.hostel") },
    { key: "code", label: t("report.col.code") },
    { key: "students", label: t("report.col.students") },
    { key: "requests", label: t("report.col.requests") },
    { key: "approved", label: t("report.col.approved") },
    { key: "rejected", label: t("report.col.rejected") },
    { key: "departures", label: t("report.col.departuresVerified") },
    { key: "returns", label: t("report.col.returnsVerified") },
    { key: "overdueFlags", label: t("report.col.overdueFlags") },
    { key: "avgApprovalMinutes", label: t("report.col.avgApprovalMinutes") },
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
  /** Translator for UI/report copy; defaults to English when omitted. */
  t?: TFunction;
  /** Selected report language; affects date labels and coded row values. */
  lang?: Language;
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

const REPORT_TITLE_KEYS: Record<ReportKind, TranslationKey> = {
  daily: "report.title.daily",
  weekly: "report.title.weekly",
  monthly: "report.title.monthly",
  student: "report.title.student",
  room: "report.title.room",
  warden: "report.title.warden",
  overdue: "report.title.overdue",
  academic: "report.title.academic",
  emergency: "report.title.emergency",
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

function fmtIso(iso: string | null | undefined, tz: string, lang: Language = "en"): string {
  if (!iso) return "—";
  return formatDateTime(iso, tz, lang, { year: false });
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
  const lang = req.lang ?? "en";
  const t = req.t ?? translator(lang);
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
  const nameOfStudent = (studentId: string) => profileOfStudent(studentId)?.fullName ?? t("report.row.student");
  const rollOf = (studentId: string) => studentOf(studentId)?.rollNo ?? "—";
  const roomOf = (studentId: string): string => {
    const s = studentOf(studentId);
    if (!s?.roomId) return t("report.row.unassigned");
    return db.rooms.find((r) => r.id === s.roomId)?.number ?? t("report.row.unassigned");
  };
  const deptOf = (studentId: string): string => {
    const s = studentOf(studentId);
    return s ? db.departments.find((d) => d.id === s.departmentId)?.name ?? "—" : "—";
  };
  const hostelOf = (hostelId: string) => db.hostels.find((h) => h.id === hostelId)?.name ?? t("report.row.hostel");
  const stateLabel = (state: string) => {
    const key = `state.${state}`;
    return hasTranslationKey(key) ? t(key) : state;
  };
  /** Coded values stay raw in the English report (stable exports/tests); te/hi display localized labels. */
  const localizeRow = (value: string, context: "emergency" | "subcategory" | "state" | "emergencyStatus") => {
    if (lang === "en") return value;
    switch (context) {
      case "emergency":
        return distributionLabel(value, t, "emergency");
      case "subcategory":
        return value === "Not specified"
          ? t("report.row.notSpecified")
          : distributionLabel(value, t, "subcategory");
      case "state":
        return stateLabel(value);
      case "emergencyStatus": {
        const key = `owner.emergency.status.${value}`;
        return hasTranslationKey(key) ? t(key) : value;
      }
    }
  };
  const distLabel = (category: string): string => {
    if (lang === "en") return category;
    if (kind === "academic") return distributionLabel(category, t, "subcategory");
    if (kind === "emergency") return distributionLabel(category, t, "emergency");
    return distributionLabel(category, t, "reason");
  };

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
      { key: "hostel", label: t("report.col.hostel") },
      { key: "code", label: t("report.col.code") },
      { key: "students", label: t("report.col.students") },
      { key: "requests", label: t("report.col.requests") },
      { key: "approved", label: t("report.col.approved") },
      { key: "rejected", label: t("report.col.rejected") },
      { key: "departures", label: t("report.col.departuresVerified") },
      { key: "returns", label: t("report.col.returnsVerified") },
      { key: "overdueFlags", label: t("report.col.overdueFlags") },
      { key: "avgApprovalMinutes", label: t("report.col.avgApprovalMinutes") },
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
    rows = built;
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
        { key: "student", label: t("report.col.student") },
        { key: "rollNo", label: t("report.col.rollNo") },
        { key: "hostel", label: t("report.col.hostel") },
        { key: "room", label: t("report.col.room") },
        { key: "department", label: t("report.col.department") },
        { key: "requests", label: t("report.col.requests") },
        { key: "approved", label: t("report.col.approved") },
        { key: "rejected", label: t("report.col.rejected") },
        { key: "departures", label: t("report.col.departures") },
        { key: "returns", label: t("report.col.returns") },
        { key: "overdueFlags", label: t("report.col.overdueFlags") },
        { key: "lateReturns", label: t("report.col.lateReturns") },
        { key: "lastRequestAt", label: t("report.col.lastRequestAt") },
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
          lastRequestAt: fmtIso(lastRequestAt, tz, lang),
        };
      });
      built.sort((a, b) => Number(b.requests) - Number(a.requests) || String(a.student).localeCompare(String(b.student)));
      rows = built;
      for (const key of ["requests", "approved", "rejected", "departures", "returns", "overdueFlags", "lateReturns"] as const) {
        totals[key] = built.reduce((s, r) => s + Number(r[key]), 0);
      }
      categoryDistribution = distribute(reasonCounts());
      extraObservations.push(
        t("report.obs.students", {
          count: built.length,
          top: built[0]
            ? t("report.obs.topStudent", { name: built[0].student, count: built[0].requests })
            : t("report.obs.none"),
        }),
      );
      break;
    }

    case "room": {
      columns = [
        { key: "hostel", label: t("report.col.hostel") },
        { key: "room", label: t("report.col.room") },
        { key: "students", label: t("report.col.students") },
        { key: "requests", label: t("report.col.requests") },
        { key: "departures", label: t("report.col.departures") },
        { key: "returns", label: t("report.col.returns") },
        { key: "overdueFlags", label: t("report.col.overdueFlags") },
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
        t("report.obs.rooms", {
          count: built.length,
          top: built[0]
            ? t("report.obs.topRoom", { room: built[0].room, count: built[0].requests })
            : t("report.obs.none"),
        }),
      );
      break;
    }

    case "warden": {
      columns = [
        { key: "warden", label: t("report.col.warden") },
        { key: "hostels", label: t("report.col.hostels") },
        { key: "decisions", label: t("report.col.decisions") },
        { key: "approvals", label: t("report.col.approvals") },
        { key: "rejections", label: t("report.col.rejections") },
        { key: "avgResponseMinutes", label: t("report.col.avgResponseMinutes") },
        { key: "exitsVerified", label: t("report.col.exitsVerified") },
        { key: "returnsVerified", label: t("report.col.returnsVerified") },
        { key: "pendingNow", label: t("report.col.pendingNow") },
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
          warden: profile?.fullName ?? t("report.row.warden"),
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
        t("report.obs.wardens", {
          count: built.length,
          decisions: totalDecisions,
          pending: totals.pendingNow,
        }),
      );
      break;
    }

    case "overdue": {
      columns = [
        { key: "student", label: t("report.col.student") },
        { key: "rollNo", label: t("report.col.rollNo") },
        { key: "hostel", label: t("report.col.hostel") },
        { key: "room", label: t("report.col.room") },
        { key: "destination", label: t("report.col.destination") },
        { key: "reason", label: t("report.col.reasonCategory") },
        { key: "expectedReturnAt", label: t("report.col.expectedReturnAt") },
        { key: "overdueFlaggedAt", label: t("report.col.overdueFlaggedAt") },
        { key: "returnedAt", label: t("report.col.returnedAt") },
        { key: "delayMinutes", label: t("report.col.delayMinutes") },
        { key: "status", label: t("report.col.status") },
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
        const status = r.state === "OVERDUE" ? "Outstanding" : r.state === "RETURNED" ? (late ? "Returned late" : "Returned") : r.state;
        return {
          student: nameOfStudent(r.studentId),
          rollNo: rollOf(r.studentId),
          hostel: hostelOf(r.hostelId),
          room: roomOf(r.studentId),
          destination: r.destination,
          reason: reasonLabel(r.reasonCategory, t),
          expectedReturnAt: fmtIso(r.expectedReturnAt, tz, lang),
          overdueFlaggedAt: fmtIso(r.overdueFlaggedAt, tz, lang),
          returnedAt: fmtIso(r.returnedAt, tz, lang),
          delayMinutes,
          status:
            lang === "en"
              ? status
              : status === "Outstanding"
                ? t("report.row.outstanding")
                : status === "Returned late"
                  ? t("report.row.returnedLate")
                  : status === "Returned"
                    ? t("report.row.returned")
                    : stateLabel(status),
        };
      });
      const outstanding = rows.filter((r) => r.status === (lang === "en" ? "Outstanding" : t("report.row.outstanding"))).length;
      totals = {
        records: rows.length,
        outstanding,
        delayMinutes: rows.reduce((s, r) => s + Number(r.delayMinutes), 0),
      };
      categoryDistribution = distribute(reasonCounts());
      extraObservations.push(
        t("report.obs.overdue", { count: rows.length, outstanding }),
      );
      break;
    }

    case "academic": {
      columns = [
        { key: "student", label: t("report.col.student") },
        { key: "rollNo", label: t("report.col.rollNo") },
        { key: "hostel", label: t("report.col.hostel") },
        { key: "room", label: t("report.col.room") },
        { key: "category", label: t("report.col.category") },
        { key: "subcategory", label: t("report.col.subcategory") },
        { key: "destination", label: t("report.col.destination") },
        { key: "reason", label: t("report.col.reason") },
        { key: "submittedAt", label: t("report.col.submittedAt") },
        { key: "state", label: t("report.col.state") },
      ];
      const academicReqs = submitted
        .filter((r) => ACADEMIC_CATEGORIES.includes(r.reasonCategory))
        .sort((a, b) => (b.submittedAt ?? "").localeCompare(a.submittedAt ?? ""));
      rows = academicReqs.map((r) => ({
        student: nameOfStudent(r.studentId),
        rollNo: rollOf(r.studentId),
        hostel: hostelOf(r.hostelId),
        room: roomOf(r.studentId),
        category: reasonLabel(r.reasonCategory, t),
        subcategory: lang === "en" ? r.academicSubcategory ?? "Not specified" : localizeRow(r.academicSubcategory ?? "Not specified", "subcategory"),
        destination: r.destination,
        reason: r.reasonText,
        submittedAt: fmtIso(r.submittedAt, tz, lang),
        state: localizeRow(r.state, "state"),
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
        t("report.obs.academic", {
          requests: rows.length,
          students: new Set(academicReqs.map((r) => r.studentId)).size,
          top: categoryDistribution[0]
            ? t("report.obs.academicTop", {
                category: distLabel(categoryDistribution[0].category),
                count: categoryDistribution[0].count,
              })
            : t("report.obs.academicNone"),
        }),
      );
      break;
    }

    case "emergency": {
      columns = [
        { key: "student", label: t("report.col.student") },
        { key: "rollNo", label: t("report.col.rollNo") },
        { key: "hostel", label: t("report.col.hostel") },
        { key: "room", label: t("report.col.room") },
        { key: "type", label: t("report.col.type") },
        { key: "status", label: t("report.col.status") },
        { key: "createdAt", label: t("report.col.createdAt") },
        { key: "acknowledgedAt", label: t("report.col.acknowledgedAt") },
        { key: "acknowledgedBy", label: t("report.col.acknowledgedBy") },
        { key: "resolvedAt", label: t("report.col.resolvedAt") },
        { key: "resolvedBy", label: t("report.col.resolvedBy") },
        { key: "minutesToAck", label: t("report.col.minutesToAck") },
        { key: "minutesToResolve", label: t("report.col.minutesToResolve") },
        { key: "escalated", label: t("report.col.escalated") },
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
        type: localizeRow(e.type, "emergency"),
        status: localizeRow(e.status, "emergencyStatus"),
        createdAt: fmtIso(e.createdAt, tz, lang),
        acknowledgedAt: fmtIso(e.acknowledgedAt, tz, lang),
        acknowledgedBy: personName(e.acknowledgedBy),
        resolvedAt: fmtIso(e.resolvedAt, tz, lang),
        resolvedBy: personName(e.resolvedBy),
        minutesToAck: e.acknowledgedAt
          ? Math.max(0, minutesBetween(e.createdAt, e.acknowledgedAt))
          : null,
        minutesToResolve: e.resolvedAt ? Math.max(0, minutesBetween(e.createdAt, e.resolvedAt)) : null,
        escalated: e.escalatedAt ? t("report.row.yes") : t("report.row.no"),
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
        t("report.obs.emergency", {
          reports: rows.length,
          resolved,
          acknowledged,
          open: list.length - resolved - acknowledged,
          escalated,
        }),
      );
      break;
    }
  }

  if (lang !== "en") {
    categoryDistribution = categoryDistribution.map((d) => ({ ...d, category: distLabel(d.category) }));
  }

  const stats = computeHistoricalStats(db, range.from, range.to, hostelIds);
  const topCategory = categoryDistribution[0];
  const spanLabel = formatRangeSpan(range.fromKey, range.toKey, tz, lang);
  const observations = [
    t("report.obs.range", { range: spanLabel, tz }),
    t("report.obs.requests", {
      requests: stats.requests,
      students: stats.uniqueStudents,
      departures: stats.departures,
      returns: stats.returns,
      overdueFlags: stats.overdueFlags,
    }),
    t("report.obs.decisions", {
      approved: stats.approved,
      rejected: stats.rejected,
      rate: stats.approvalRatePct,
      minutes: stats.avgApprovalMinutes,
    }),
    t("report.obs.late", {
      late: stats.lateReturns,
      returned: stats.returnedTrips,
      pct: stats.lateReturnPct,
      avg: stats.avgReturnDelayMinutes,
      academic: stats.academicPct,
    }),
    t("report.obs.timeOutside", {
      avg: stats.avgTimeOutsideMinutes,
      trips: stats.completedTrips,
      reported: stats.emergenciesReported,
      resolved: stats.emergenciesResolved,
    }),
  ];
  if (topCategory) {
    observations.push(
      t("report.obs.topBucket", {
        category: topCategory.category,
        count: topCategory.count,
        pct: topCategory.pct,
      }),
    );
  }
  if (stats.requests === 0 && kind !== "emergency") {
    observations.push(t("report.obs.noActivity"));
  }
  observations.push(...extraObservations);

  return {
    kind,
    title: t(REPORT_TITLE_KEYS[kind]),
    subtitle: `${db.institution.name} · ${spanLabel}`,
    fromIso: range.from.toISOString(),
    toIso: range.to.toISOString(),
    rangeLabel: spanLabel,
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
