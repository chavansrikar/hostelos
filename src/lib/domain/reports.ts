import { addDaysToDateKey, dateKeyInTz, formatDate, minutesBetween, startOfZonedDayUtc } from "./time";
import type { DemoDb } from "./types";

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
