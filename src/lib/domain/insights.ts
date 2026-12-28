import {
  computeHistoricalStats,
  getAcademicSplit,
  getActiveDays,
  getDepartmentRange,
  getPeakPeriods,
  getRepeatRequesters,
  getReturnDelayStats,
  getRoomPatterns,
  getTimeOutsideMetrics,
  getWeekdayWeekend,
  type AcademicSplit,
  type ActiveDaysSummary,
  type DepartmentRangeRow,
  type HistoricalStats,
  type PeakPeriods,
  type RepeatRequestersSummary,
  type ReturnDelayStats,
  type RoomPatternRow,
  type TimeOutsideMetrics,
  type WeekdayWeekendSplit,
} from "./analytics";
import { previousRange, type DateRange } from "./ranges";
import { formatDuration } from "./time";
import type { DemoDb, ReasonCategory } from "./types";

export type InsightTone = "neutral" | "info" | "success" | "warning" | "danger";

export interface Insight {
  id: string;
  kind: "fact" | "trend" | "anomaly";
  tone: InsightTone;
  title: string;
  detail: string;
  href?: string;
}

export interface ActionItem {
  id: string;
  tone: InsightTone;
  title: string;
  detail: string;
  href?: string;
}

export interface MetricComparison {
  key: string;
  label: string;
  current: number;
  previous: number;
  /** null when there is no previous baseline (previous = 0, current > 0). */
  deltaPct: number | null;
  direction: "up" | "down" | "flat";
}

export interface OwnerIntelligence {
  range: DateRange;
  comparisonRange: DateRange;
  current: HistoricalStats;
  previous: HistoricalStats;
  comparisons: MetricComparison[];
  insights: Insight[];
  actions: ActionItem[];
  peaks: PeakPeriods;
  activeDays: ActiveDaysSummary;
  repeats: RepeatRequestersSummary;
  weekdayWeekend: WeekdayWeekendSplit;
  academic: AcademicSplit;
  timeOutside: TimeOutsideMetrics;
  returnDelay: ReturnDelayStats;
  rooms: RoomPatternRow[];
  departments: DepartmentRangeRow[];
  pendingByWarden: { wardenId: string; wardenName: string; hostelNames: string[]; pending: number }[];
  openEmergenciesNow: number;
}

export const REASON_CATEGORY_LABELS: Record<ReasonCategory, string> = {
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

export function compareMetric(
  key: string,
  label: string,
  current: number,
  previous: number,
): MetricComparison {
  const direction: MetricComparison["direction"] =
    current > previous ? "up" : current < previous ? "down" : "flat";
  const deltaPct =
    previous === 0
      ? current === 0
        ? 0
        : null
      : Math.round(((current - previous) / previous) * 100);
  return { key, label, current, previous, deltaPct, direction };
}

export function formatDelta(comparison: Pick<MetricComparison, "current" | "previous" | "deltaPct">): string {
  if (comparison.current === comparison.previous) return "no change vs previous period";
  if (comparison.deltaPct === null) return `new vs previous period (was ${comparison.previous})`;
  const sign = comparison.deltaPct > 0 ? "+" : "";
  return `${sign}${comparison.deltaPct}% vs previous period (was ${comparison.previous})`;
}

function pct(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

/**
 * Builds factual, numeric owner intelligence for a date range plus a
 * comparison against the immediately preceding period. Every statement is
 * derived from records in the range; when there is no data the copy says so.
 */
export function buildOwnerIntelligence(
  db: DemoDb,
  range: DateRange,
  now: Date,
  hostelIds?: string[],
): OwnerIntelligence {
  const tz = db.institution.timezone;
  const comparisonRange = previousRange(range, tz);
  const set = hostelIds ? new Set(hostelIds) : null;
  const scoped = (hostelId: string) => !set || set.has(hostelId);

  const current = computeHistoricalStats(db, range.from, range.to, hostelIds);
  const previous = computeHistoricalStats(db, comparisonRange.from, comparisonRange.to, hostelIds);
  const peaks = getPeakPeriods(db, range.from, range.to, hostelIds);
  const activeDays = getActiveDays(db, range.from, range.to, hostelIds);
  const repeats = getRepeatRequesters(db, range.from, range.to, hostelIds);
  const weekdayWeekend = getWeekdayWeekend(db, range.from, range.to, hostelIds);
  const academic = getAcademicSplit(db, range.from, range.to, hostelIds);
  const timeOutside = getTimeOutsideMetrics(db, range.from, range.to, hostelIds);
  const returnDelay = getReturnDelayStats(db, range.from, range.to, hostelIds);
  const rooms = getRoomPatterns(db, range.from, range.to, hostelIds, 5);
  const departments = getDepartmentRange(db, range.from, range.to, hostelIds);

  const comparisons: MetricComparison[] = [
    compareMetric("requests", "Exit requests", current.requests, previous.requests),
    compareMetric("departures", "Verified departures", current.departures, previous.departures),
    compareMetric("returns", "Verified returns", current.returns, previous.returns),
    compareMetric("overdueFlags", "Overdue flags", current.overdueFlags, previous.overdueFlags),
    compareMetric("lateReturns", "Late returns", current.lateReturns, previous.lateReturns),
    compareMetric("avgTimeOutsideMinutes", "Avg time outside (min)", current.avgTimeOutsideMinutes, previous.avgTimeOutsideMinutes),
    compareMetric("avgApprovalMinutes", "Avg approval time (min)", current.avgApprovalMinutes, previous.avgApprovalMinutes),
    compareMetric("academicRequests", "Academic requests", current.academicRequests, previous.academicRequests),
    compareMetric("emergenciesReported", "Emergencies reported", current.emergenciesReported, previous.emergenciesReported),
  ];
  const cmp = (key: string) => comparisons.find((c) => c.key === key)!;

  // Pending approvals grouped by the wardens responsible for those hostels.
  const pendingByWarden = db.wardens
    .filter((w) => w.status === "active" && w.hostelIds.some((id) => scoped(id)))
    .map((w) => {
      const hostelIdsAssigned = w.hostelIds.filter((id) => scoped(id));
      const pending = db.requests.filter(
        (r) => r.state === "PENDING" && hostelIdsAssigned.includes(r.hostelId),
      ).length;
      const profile = db.profiles.find((p) => p.id === w.profileId);
      return {
        wardenId: w.id,
        wardenName: profile?.fullName ?? "Warden",
        hostelNames: hostelIdsAssigned.map((id) => db.hostels.find((h) => h.id === id)?.name ?? id),
        pending,
      };
    })
    .sort((a, b) => b.pending - a.pending);

  const openEmergenciesNow = (db.emergencyEvents ?? []).filter(
    (e) => e.status !== "resolved" && scoped(e.hostelId),
  ).length;

  // ── Factual insights (numbers + comparison) ──
  const insights: Insight[] = [];

  insights.push({
    id: "requests",
    kind: "trend",
    tone: "info",
    title:
      current.requests > 0
        ? `${current.requests} exit request${current.requests === 1 ? "" : "s"} in this period`
        : "No exit requests in this period",
    detail: `Previous period: ${previous.requests}. ${formatDelta(cmp("requests"))}.`,
  });

  const topCat = getTopCategory(db, range.from, range.to, hostelIds);
  insights.push({
    id: "academic",
    kind: "fact",
    tone: "neutral",
    title:
      current.requests > 0
        ? `Academic reasons: ${academic.academic} of ${current.requests} (${academic.academicPct}%)`
        : "Academic vs personal split unavailable (no requests)",
    detail:
      current.requests > 0
        ? `${academic.other} non-academic request${academic.other === 1 ? "" : "s"}.${
            academic.bySubcategory[0]
              ? ` Top academic sub-category: ${academic.bySubcategory[0].label} (${academic.bySubcategory[0].count}).`
              : ""
          }${topCat ? ` Most common category overall: ${REASON_CATEGORY_LABELS[topCat.category]} (${topCat.count}, ${topCat.pct}%).` : ""}`
        : `Previous period had ${previous.requests} request${previous.requests === 1 ? "" : "s"}.`,
  });

  insights.push({
    id: "active-days",
    kind: "fact",
    tone: "neutral",
    title: `Activity recorded on ${activeDays.activeDays} of ${activeDays.totalDays} day${activeDays.totalDays === 1 ? "" : "s"}`,
    detail:
      activeDays.activeDays > 0
        ? `${Math.round((current.requests / activeDays.activeDays) * 10) / 10} requests per active day; ${current.uniqueStudents} unique student${current.uniqueStudents === 1 ? "" : "s"} submitted requests.`
        : "No requests, verified movements or emergencies were recorded in this range.",
  });

  if (peaks.peakDeparture || peaks.peakReturn) {
    const parts: string[] = [];
    if (peaks.peakDeparture) {
      parts.push(`Most departures verified around ${peaks.peakDeparture.label} (${peaks.peakDeparture.count}).`);
    }
    if (peaks.peakReturn) {
      parts.push(`Most returns verified around ${peaks.peakReturn.label} (${peaks.peakReturn.count}).`);
    }
    insights.push({
      id: "peaks",
      kind: "fact",
      tone: "info",
      title: `Peak departure time: ${peaks.peakDeparture ? peaks.peakDeparture.label : "none"}; peak return time: ${peaks.peakReturn ? peaks.peakReturn.label : "none"}`,
      detail: parts.join(" "),
    });
  } else {
    insights.push({
      id: "peaks",
      kind: "fact",
      tone: "neutral",
      title: "No verified departures or returns in this period",
      detail: `Previous period: ${previous.departures} departures and ${previous.returns} returns verified.`,
    });
  }

  insights.push({
    id: "time-outside",
    kind: "trend",
    tone: "neutral",
    title:
      timeOutside.trips > 0
        ? `Average time outside: ${formatDuration(timeOutside.avgMinutes)}`
        : "No completed trips in this period",
    detail:
      timeOutside.trips > 0
        ? `${timeOutside.trips} completed trip${timeOutside.trips === 1 ? "" : "s"}; median ${formatDuration(timeOutside.medianMinutes)}, longest ${formatDuration(timeOutside.longestMinutes)}. ${formatDelta(cmp("avgTimeOutsideMinutes"))}.`
        : `Previous period average: ${previous.avgTimeOutsideMinutes} min across ${previous.completedTrips} completed trip${previous.completedTrips === 1 ? "" : "s"}.`,
  });

  insights.push({
    id: "late-returns",
    kind: "trend",
    tone: returnDelay.late > 0 ? "warning" : "success",
    title:
      returnDelay.returned > 0
        ? `Late returns: ${returnDelay.late} of ${returnDelay.returned} (${returnDelay.latePct}%)`
        : "No returns to assess for lateness in this period",
    detail:
      returnDelay.returned > 0
        ? `Average delay ${returnDelay.avgDelayMinutes} min among late returns; longest ${returnDelay.maxDelayMinutes} min. Overdue flags: ${returnDelay.overdueFlags}. ${formatDelta(cmp("lateReturns"))}.`
        : `Previous period: ${previous.returnedTrips} return${previous.returnedTrips === 1 ? "" : "s"}, ${previous.lateReturns} late.`,
  });

  insights.push({
    id: "repeat-requests",
    kind: "fact",
    tone: "neutral",
    title: `${repeats.repeatStudents} student${repeats.repeatStudents === 1 ? "" : "s"} made 2+ requests`,
    detail:
      repeats.repeatStudents > 0
        ? `${repeats.repeatRequests} of ${current.requests} requests came from repeat requesters out of ${repeats.totalRequesters} total. Highest: ${repeats.top[0]?.name ?? "—"} (${repeats.top[0]?.count ?? 0}).`
        : `No student submitted more than one request in this period (${repeats.totalRequesters} requester${repeats.totalRequesters === 1 ? "" : "s"}).`,
  });

  insights.push({
    id: "weekday-weekend",
    kind: "fact",
    tone: "neutral",
    title: `Weekday average ${weekdayWeekend.weekdayRequestsPerDay}/day vs weekend ${weekdayWeekend.weekendRequestsPerDay}/day`,
    detail: `Weekdays: ${weekdayWeekend.weekday.requests} requests over ${weekdayWeekend.weekday.days} day(s); weekends: ${weekdayWeekend.weekend.requests} requests over ${weekdayWeekend.weekend.days} day(s).`,
  });

  insights.push({
    id: "approval",
    kind: "trend",
    tone: current.avgApprovalMinutes > db.settings.approvalSlaMinutes ? "warning" : "neutral",
    title:
      current.decided > 0
        ? `Approval rate ${current.approvalRatePct}% with average decision time ${current.avgApprovalMinutes} min`
        : "No approvals or rejections decided in this period",
    detail:
      current.decided > 0
        ? `${current.approved} approved, ${current.rejected} rejected. Policy SLA: ${db.settings.approvalSlaMinutes} min. ${formatDelta(cmp("avgApprovalMinutes"))}. Pending right now: ${current.pendingNow}.`
        : `Pending approvals right now: ${current.pendingNow}. Policy SLA: ${db.settings.approvalSlaMinutes} min.`,
  });

  insights.push({
    id: "emergencies",
    kind: "fact",
    tone: current.emergenciesReported > 0 ? "warning" : "neutral",
    title: `${current.emergenciesReported} emergenc${current.emergenciesReported === 1 ? "y" : "ies"} reported in this period`,
    detail: `${current.emergenciesResolved} resolved in this period. Unresolved right now: ${openEmergenciesNow}. ${formatDelta(cmp("emergenciesReported"))}.`,
  });

  // ── Actionable intelligence ──
  const actions: ActionItem[] = [];

  if (peaks.peakDeparture) {
    actions.push({
      id: "supervision-departure",
      tone: "info",
      title: `Plan gate supervision around ${peaks.peakDeparture.label}`,
      detail: `${peaks.peakDeparture.count} departures were verified in this hour slot during the period.`,
      href: "/owner/movement",
    });
  }
  if (peaks.peakReturn && peaks.peakReturn.count > 0) {
    actions.push({
      id: "supervision-return",
      tone: "info",
      title: `Expect return traffic around ${peaks.peakReturn.label}`,
      detail: `${peaks.peakReturn.count} returns were verified in this hour slot during the period.`,
      href: "/owner/movement",
    });
  }

  if (current.pendingNow > 0) {
    const overduePending = db.requests.filter(
      (r) =>
        r.state === "PENDING" &&
        scoped(r.hostelId) &&
        !!r.submittedAt &&
        now.getTime() - new Date(r.submittedAt).getTime() >= db.settings.approvalSlaMinutes * 60000,
    ).length;
    actions.push({
      id: "pending-approvals",
      tone: overduePending > 0 ? "warning" : "info",
      title: `${current.pendingNow} pending request${current.pendingNow === 1 ? "" : "s"} awaiting a warden decision`,
      detail:
        overduePending > 0
          ? `${overduePending} have been pending longer than the ${db.settings.approvalSlaMinutes} min policy.`
          : `Within the ${db.settings.approvalSlaMinutes} min policy window.`,
      href: "/owner/movement?filter=pending",
    });
  }

  for (const w of pendingByWarden.filter((x) => x.pending > 0).slice(0, 3)) {
    actions.push({
      id: `warden-pending-${w.wardenId}`,
      tone: "warning",
      title: `${w.wardenName} has ${w.pending} pending request${w.pending === 1 ? "" : "s"}`,
      detail: w.hostelNames.join(", "),
      href: "/owner/wardens",
    });
  }

  if (returnDelay.late > 0) {
    actions.push({
      id: "late-returns",
      tone: "warning",
      title: `Follow up on ${returnDelay.late} late return${returnDelay.late === 1 ? "" : "s"}`,
      detail: `Average delay ${returnDelay.avgDelayMinutes} min; ${returnDelay.overdueFlags} overdue flag(s) recorded in this period.`,
      href: "/owner/movement?filter=overdue",
    });
  }

  if (topCat && topCat.count > 0) {
    actions.push({
      id: "top-category",
      tone: "neutral",
      title: `Most common reason: ${REASON_CATEGORY_LABELS[topCat.category]} (${topCat.count}, ${topCat.pct}%)`,
      detail: `${current.requests} total requests in range; academic share ${current.academicPct}%.`,
      href: "/owner/analytics",
    });
  }

  if (current.avgApprovalMinutes > db.settings.approvalSlaMinutes && current.decided > 0) {
    actions.push({
      id: "approval-delay",
      tone: "warning",
      title: `Average approval time (${current.avgApprovalMinutes} min) exceeds the ${db.settings.approvalSlaMinutes} min policy`,
      detail: `${current.decided} decisions were recorded in this period. Review warden pending queues.`,
      href: "/owner/wardens",
    });
  }

  // Room/dept anomalies: only factual relative concentrations.
  const totalRoomReq = rooms.reduce((s, r) => s + r.requests, 0);
  const roomMean = rooms.length > 0 ? totalRoomReq / rooms.length : 0;
  const topRoom = rooms[0];
  if (topRoom && topRoom.requests >= 3 && rooms.length >= 3 && topRoom.requests >= roomMean * 2) {
    actions.push({
      id: `room-anomaly-${topRoom.roomId}`,
      tone: "warning",
      title: `Room ${topRoom.roomNumber} recorded ${topRoom.requests} requests (${(topRoom.requests / Math.max(1, roomMean)).toFixed(1)}× the top-room average)`,
      detail: `${topRoom.hostelName} · ${topRoom.overdue} overdue flag(s).`,
      href: "/owner/movement",
    });
  } else if (topRoom && topRoom.requests > 0) {
    actions.push({
      id: "top-room",
      tone: "neutral",
      title: `Highest-activity room: ${topRoom.roomNumber} (${topRoom.hostelName}) with ${topRoom.requests} requests`,
      detail: `${topRoom.students} student${topRoom.students === 1 ? "" : "s"} in the room submitted requests in this period.`,
      href: "/owner/movement",
    });
  }
  const topDept = departments[0];
  if (topDept && topDept.requests >= 5 && topDept.requests >= current.requests * 0.5 && departments.length >= 2) {
    actions.push({
      id: `dept-anomaly-${topDept.departmentId}`,
      tone: "warning",
      title: `${topDept.name} accounts for ${pct(topDept.requests, current.requests)}% of requests (${topDept.requests})`,
      detail: `${topDept.students} active students in scope; ${topDept.overdue} overdue flag(s).`,
      href: "/owner/analytics",
    });
  }

  if (openEmergenciesNow > 0) {
    actions.push({
      id: "open-emergencies",
      tone: "danger",
      title: `${openEmergenciesNow} unresolved emergency report${openEmergenciesNow === 1 ? "" : "s"}`,
      detail: "Review acknowledgement and resolution status with the hostel warden.",
      href: "/owner/emergencies",
    });
  }

  return {
    range,
    comparisonRange,
    current,
    previous,
    comparisons,
    insights,
    actions,
    peaks,
    activeDays,
    repeats,
    weekdayWeekend,
    academic,
    timeOutside,
    returnDelay,
    rooms,
    departments,
    pendingByWarden,
    openEmergenciesNow,
  };
}

function getTopCategory(
  db: DemoDb,
  from: Date,
  to: Date,
  hostelIds?: string[],
): { category: ReasonCategory; count: number; pct: number } | null {
  const set = hostelIds ? new Set(hostelIds) : null;
  const fromMs = from.getTime();
  const toMs = to.getTime();
  const counts = new Map<ReasonCategory, number>();
  let total = 0;
  for (const r of db.requests) {
    if (set && !set.has(r.hostelId)) continue;
    if (!r.submittedAt) continue;
    const t = new Date(r.submittedAt).getTime();
    if (t < fromMs || t > toMs) continue;
    counts.set(r.reasonCategory, (counts.get(r.reasonCategory) ?? 0) + 1);
    total += 1;
  }
  let best: { category: ReasonCategory; count: number } | null = null;
  for (const [category, count] of counts) {
    if (!best || count > best.count) best = { category, count };
  }
  return best ? { ...best, pct: total ? Math.round((best.count / total) * 100) : 0 } : null;
}
