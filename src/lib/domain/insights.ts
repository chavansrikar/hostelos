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
import { distributionLabel, reasonLabel, translator, type TFunction } from "@/i18n";
import type { DemoDb, Language, ReasonCategory } from "./types";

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

export function formatDelta(
  comparison: Pick<MetricComparison, "current" | "previous" | "deltaPct">,
  t: TFunction = translator("en"),
): string {
  if (comparison.current === comparison.previous) return t("insight.delta.noChange");
  if (comparison.deltaPct === null) {
    return t("insight.delta.new", { previous: comparison.previous });
  }
  const sign = comparison.deltaPct > 0 ? "+" : "";
  return t("insight.delta.change", {
    sign,
    pct: comparison.deltaPct,
    previous: comparison.previous,
  });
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
  t: TFunction = translator("en"),
  lang: Language = "en",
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
    compareMetric("requests", t("insight.compare.requests"), current.requests, previous.requests),
    compareMetric("departures", t("insight.compare.departures"), current.departures, previous.departures),
    compareMetric("returns", t("insight.compare.returns"), current.returns, previous.returns),
    compareMetric("overdueFlags", t("insight.compare.overdueFlags"), current.overdueFlags, previous.overdueFlags),
    compareMetric("lateReturns", t("insight.compare.lateReturns"), current.lateReturns, previous.lateReturns),
    compareMetric(
      "avgTimeOutsideMinutes",
      t("insight.compare.avgTimeOutsideMinutes"),
      current.avgTimeOutsideMinutes,
      previous.avgTimeOutsideMinutes,
    ),
    compareMetric(
      "avgApprovalMinutes",
      t("insight.compare.avgApprovalMinutes"),
      current.avgApprovalMinutes,
      previous.avgApprovalMinutes,
    ),
    compareMetric("academicRequests", t("insight.compare.academicRequests"), current.academicRequests, previous.academicRequests),
    compareMetric(
      "emergenciesReported",
      t("insight.compare.emergenciesReported"),
      current.emergenciesReported,
      previous.emergenciesReported,
    ),
  ];
  const cmp = (key: string) => comparisons.find((c) => c.key === key)!;
  const delta = (key: string) => formatDelta(cmp(key), t);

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
        wardenName: profile?.fullName ?? t("common.warden"),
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
        ? t("insight.requests.title", { count: current.requests })
        : t("insight.requests.empty"),
    detail: t("insight.requests.detail", {
      previous: previous.requests,
      delta: delta("requests"),
    }),
  });

  const topCat = getTopCategory(db, range.from, range.to, hostelIds);
  insights.push({
    id: "academic",
    kind: "fact",
    tone: "neutral",
    title:
      current.requests > 0
        ? t("insight.academic.title", {
            academic: academic.academic,
            requests: current.requests,
            pct: academic.academicPct,
          })
        : t("insight.academic.empty"),
    detail:
      current.requests > 0
        ? `${t("insight.academic.detail", { other: academic.other })}${
            academic.bySubcategory[0]
              ? ` ${t("insight.academic.topSub", {
                  label: distributionLabel(academic.bySubcategory[0].subcategory, t, "subcategory"),
                  count: academic.bySubcategory[0].count,
                })}`
              : ""
          }${
            topCat
              ? ` ${t("insight.academic.topCategory", {
                  label: reasonLabel(topCat.category, t),
                  count: topCat.count,
                  pct: topCat.pct,
                })}`
              : ""
          }`
        : t("insight.academic.previous", { previous: previous.requests }),
  });

  insights.push({
    id: "active-days",
    kind: "fact",
    tone: "neutral",
    title: t("insight.activeDays.title", {
      active: activeDays.activeDays,
      total: activeDays.totalDays,
    }),
    detail:
      activeDays.activeDays > 0
        ? t("insight.activeDays.detail", {
            rate: Math.round((current.requests / activeDays.activeDays) * 10) / 10,
            unique: current.uniqueStudents,
          })
        : t("insight.activeDays.empty"),
  });

  if (peaks.peakDeparture || peaks.peakReturn) {
    const parts: string[] = [];
    if (peaks.peakDeparture) {
      parts.push(
        t("insight.peaks.departurePart", {
          label: peaks.peakDeparture.label,
          count: peaks.peakDeparture.count,
        }),
      );
    }
    if (peaks.peakReturn) {
      parts.push(
        t("insight.peaks.returnPart", {
          label: peaks.peakReturn.label,
          count: peaks.peakReturn.count,
        }),
      );
    }
    insights.push({
      id: "peaks",
      kind: "fact",
      tone: "info",
      title: t("insight.peaks.title", {
        departure: peaks.peakDeparture ? peaks.peakDeparture.label : t("insight.peaks.none"),
        returnTime: peaks.peakReturn ? peaks.peakReturn.label : t("insight.peaks.none"),
      }),
      detail: parts.join(" "),
    });
  } else {
    insights.push({
      id: "peaks",
      kind: "fact",
      tone: "neutral",
      title: t("insight.peaks.empty"),
      detail: t("insight.peaks.previous", {
        departures: previous.departures,
        returns: previous.returns,
      }),
    });
  }

  insights.push({
    id: "time-outside",
    kind: "trend",
    tone: "neutral",
    title:
      timeOutside.trips > 0
        ? t("insight.timeOutside.title", {
            duration: formatDuration(timeOutside.avgMinutes, lang),
          })
        : t("insight.timeOutside.empty"),
    detail:
      timeOutside.trips > 0
        ? t("insight.timeOutside.detail", {
            trips: timeOutside.trips,
            median: formatDuration(timeOutside.medianMinutes, lang),
            longest: formatDuration(timeOutside.longestMinutes, lang),
            delta: delta("avgTimeOutsideMinutes"),
          })
        : t("insight.timeOutside.previous", {
            average: previous.avgTimeOutsideMinutes,
            trips: previous.completedTrips,
          }),
  });

  insights.push({
    id: "late-returns",
    kind: "trend",
    tone: returnDelay.late > 0 ? "warning" : "success",
    title:
      returnDelay.returned > 0
        ? t("insight.lateReturns.title", {
            late: returnDelay.late,
            returned: returnDelay.returned,
            pct: returnDelay.latePct,
          })
        : t("insight.lateReturns.none"),
    detail:
      returnDelay.returned > 0
        ? t("insight.lateReturns.detail", {
            avg: returnDelay.avgDelayMinutes,
            max: returnDelay.maxDelayMinutes,
            flags: returnDelay.overdueFlags,
            delta: delta("lateReturns"),
          })
        : t("insight.lateReturns.previous", {
            returned: previous.returnedTrips,
            late: previous.lateReturns,
          }),
  });

  insights.push({
    id: "repeat-requests",
    kind: "fact",
    tone: "neutral",
    title: t("insight.repeatRequests.title", { students: repeats.repeatStudents }),
    detail:
      repeats.repeatStudents > 0
        ? t("insight.repeatRequests.detail", {
            repeat: repeats.repeatRequests,
            requests: current.requests,
            total: repeats.totalRequesters,
            name: repeats.top[0]?.name ?? "—",
            count: repeats.top[0]?.count ?? 0,
          })
        : t("insight.repeatRequests.none", { total: repeats.totalRequesters }),
  });

  insights.push({
    id: "weekday-weekend",
    kind: "fact",
    tone: "neutral",
    title: t("insight.weekdayWeekend.title", {
      weekday: weekdayWeekend.weekdayRequestsPerDay,
      weekend: weekdayWeekend.weekendRequestsPerDay,
    }),
    detail: t("insight.weekdayWeekend.detail", {
      weekdayRequests: weekdayWeekend.weekday.requests,
      weekdayDays: weekdayWeekend.weekday.days,
      weekendRequests: weekdayWeekend.weekend.requests,
      weekendDays: weekdayWeekend.weekend.days,
    }),
  });

  insights.push({
    id: "approval",
    kind: "trend",
    tone: current.avgApprovalMinutes > db.settings.approvalSlaMinutes ? "warning" : "neutral",
    title:
      current.decided > 0
        ? t("insight.approval.title", {
            rate: current.approvalRatePct,
            minutes: current.avgApprovalMinutes,
          })
        : t("insight.approval.none"),
    detail:
      current.decided > 0
        ? t("insight.approval.detail", {
            approved: current.approved,
            rejected: current.rejected,
            sla: db.settings.approvalSlaMinutes,
            delta: delta("avgApprovalMinutes"),
            pending: current.pendingNow,
          })
        : t("insight.approval.noDecision", {
            pending: current.pendingNow,
            sla: db.settings.approvalSlaMinutes,
          }),
  });

  insights.push({
    id: "emergencies",
    kind: "fact",
    tone: current.emergenciesReported > 0 ? "warning" : "neutral",
    title: t("insight.emergencies.title", { count: current.emergenciesReported }),
    detail: t("insight.emergencies.detail", {
      resolved: current.emergenciesResolved,
      open: openEmergenciesNow,
      delta: delta("emergenciesReported"),
    }),
  });

  // ── Actionable intelligence ──
  const actions: ActionItem[] = [];

  if (peaks.peakDeparture) {
    actions.push({
      id: "supervision-departure",
      tone: "info",
      title: t("action.supervisionDeparture.title", { label: peaks.peakDeparture.label }),
      detail: t("action.supervisionDeparture.detail", { count: peaks.peakDeparture.count }),
      href: "/owner/movement",
    });
  }
  if (peaks.peakReturn && peaks.peakReturn.count > 0) {
    actions.push({
      id: "supervision-return",
      tone: "info",
      title: t("action.supervisionReturn.title", { label: peaks.peakReturn.label }),
      detail: t("action.supervisionReturn.detail", { count: peaks.peakReturn.count }),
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
      title: t("action.pendingApprovals.title", { count: current.pendingNow }),
      detail:
        overduePending > 0
          ? t("action.pendingApprovals.overdue", {
              count: overduePending,
              sla: db.settings.approvalSlaMinutes,
            })
          : t("action.pendingApprovals.within", { sla: db.settings.approvalSlaMinutes }),
      href: "/owner/movement?filter=pending",
    });
  }

  for (const w of pendingByWarden.filter((x) => x.pending > 0).slice(0, 3)) {
    actions.push({
      id: `warden-pending-${w.wardenId}`,
      tone: "warning",
      title: t("action.wardenPending.title", { name: w.wardenName, count: w.pending }),
      detail: w.hostelNames.join(", "),
      href: "/owner/wardens",
    });
  }

  if (returnDelay.late > 0) {
    actions.push({
      id: "late-returns",
      tone: "warning",
      title: t("action.lateReturns.title", { count: returnDelay.late }),
      detail: t("action.lateReturns.detail", {
        avg: returnDelay.avgDelayMinutes,
        flags: returnDelay.overdueFlags,
      }),
      href: "/owner/movement?filter=overdue",
    });
  }

  if (topCat && topCat.count > 0) {
    actions.push({
      id: "top-category",
      tone: "neutral",
      title: t("action.topCategory.title", {
        category: reasonLabel(topCat.category, t),
        count: topCat.count,
        pct: topCat.pct,
      }),
      detail: t("action.topCategory.detail", {
        requests: current.requests,
        pct: current.academicPct,
      }),
      href: "/owner/analytics",
    });
  }

  if (current.avgApprovalMinutes > db.settings.approvalSlaMinutes && current.decided > 0) {
    actions.push({
      id: "approval-delay",
      tone: "warning",
      title: t("action.approvalDelay.title", {
        avg: current.avgApprovalMinutes,
        sla: db.settings.approvalSlaMinutes,
      }),
      detail: t("action.approvalDelay.detail", { decisions: current.decided }),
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
      title: t("action.roomAnomaly.title", {
        room: topRoom.roomNumber,
        requests: topRoom.requests,
        ratio: (topRoom.requests / Math.max(1, roomMean)).toFixed(1),
      }),
      detail: t("action.roomAnomaly.detail", {
        hostel: topRoom.hostelName,
        flags: topRoom.overdue,
      }),
      href: "/owner/movement",
    });
  } else if (topRoom && topRoom.requests > 0) {
    actions.push({
      id: "top-room",
      tone: "neutral",
      title: t("action.topRoom.title", {
        room: topRoom.roomNumber,
        hostel: topRoom.hostelName,
        requests: topRoom.requests,
      }),
      detail: t("action.topRoom.detail", { students: topRoom.students }),
      href: "/owner/movement",
    });
  }
  const topDept = departments[0];
  if (topDept && topDept.requests >= 5 && topDept.requests >= current.requests * 0.5 && departments.length >= 2) {
    actions.push({
      id: `dept-anomaly-${topDept.departmentId}`,
      tone: "warning",
      title: t("action.deptAnomaly.title", {
        department: topDept.name,
        pct: pct(topDept.requests, current.requests),
        count: topDept.requests,
      }),
      detail: t("action.deptAnomaly.detail", {
        students: topDept.students,
        flags: topDept.overdue,
      }),
      href: "/owner/analytics",
    });
  }

  if (openEmergenciesNow > 0) {
    actions.push({
      id: "open-emergencies",
      tone: "danger",
      title: t("action.openEmergencies.title", { count: openEmergenciesNow }),
      detail: t("action.openEmergencies.detail"),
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
    const submitted = new Date(r.submittedAt).getTime();
    if (submitted < fromMs || submitted > toMs) continue;
    counts.set(r.reasonCategory, (counts.get(r.reasonCategory) ?? 0) + 1);
    total += 1;
  }
  let best: { category: ReasonCategory; count: number } | null = null;
  for (const [category, count] of counts) {
    if (!best || count > best.count) best = { category, count };
  }
  return best ? { ...best, pct: total ? Math.round((best.count / total) * 100) : 0 } : null;
}
