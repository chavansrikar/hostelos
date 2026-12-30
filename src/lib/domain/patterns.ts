import type {
  CanteenMenuItem,
  CanteenOrder,
  DemoDb,
  ExitRequest,
  Hostel,
  PrintJob,
  ReasonCategory,
  StaffMember,
} from "./types";

/**
 * Productive-time patterns and per-hostel watchtower digest.
 *
 * Both views are strictly aggregate and factual: they never rank or name
 * individual students and never produce punitive scores. "Productive time"
 * means completed-trip minutes that fell inside academic hours (08:00–18:00
 * local) evaluated in the institution timezone.
 */

export const ACADEMIC_DAY_START_HOUR = 8;
export const ACADEMIC_DAY_END_HOUR = 18;
const DAY_MS = 24 * 60 * 60 * 1000;

const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let fmt = formatterCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
      weekday: "short",
    });
    formatterCache.set(timeZone, fmt);
  }
  return fmt;
}

export interface LocalDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  /** 0 = Sunday … 6 = Saturday. */
  weekday: number;
}

export function localDateParts(date: Date, timeZone: string): LocalDateParts {
  let year = 1970;
  let month = 1;
  let day = 1;
  let hour = 0;
  let minute = 0;
  let weekday = 4;
  for (const part of partsFormatter(timeZone).formatToParts(date)) {
    if (part.type === "year") year = Number(part.value);
    else if (part.type === "month") month = Number(part.value);
    else if (part.type === "day") day = Number(part.value);
    else if (part.type === "hour") {
      // Some ICU builds emit "24" for midnight even with h23.
      const h = Number(part.value);
      hour = h === 24 ? 0 : h;
    } else if (part.type === "minute") minute = Number(part.value);
    else if (part.type === "weekday") {
      const idx = WEEKDAY_SHORT.indexOf(part.value as (typeof WEEKDAY_SHORT)[number]);
      if (idx >= 0) weekday = idx;
    }
  }
  return { year, month, day, hour, minute, weekday };
}

/** Offset of the given timezone at `date` in milliseconds (local − UTC). */
function timeZoneOffsetMs(date: Date, timeZone: string): number {
  const p = localDateParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, date.getUTCSeconds(), date.getUTCMilliseconds());
  return asUtc - date.getTime();
}

/** Converts a local wall-clock time in `timeZone` to a UTC instant. */
export function zonedTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string,
): number {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const first = guess - timeZoneOffsetMs(new Date(guess), timeZone);
  // Second pass corrects for DST transitions between the guess and result.
  return guess - timeZoneOffsetMs(new Date(first), timeZone);
}

/**
 * Minutes of a trip [exitedAt, returnedAt] that fall inside 08:00–18:00 local
 * on each calendar day of the institution timezone. Trips may span multiple days.
 */
export function productiveMinutesBetween(
  exitedAt: string | null,
  returnedAt: string | null,
  timeZone: string,
): number {
  if (!exitedAt || !returnedAt) return 0;
  const startMs = Date.parse(exitedAt);
  const endMs = Date.parse(returnedAt);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return 0;

  const startLocal = localDateParts(new Date(startMs), timeZone);
  let cursor = Date.UTC(startLocal.year, startLocal.month - 1, startLocal.day);
  let totalMs = 0;
  for (let guard = 0; guard < 370; guard += 1) {
    const y = new Date(cursor).getUTCFullYear();
    const m = new Date(cursor).getUTCMonth() + 1;
    const d = new Date(cursor).getUTCDate();
    const windowStart = zonedTimeToUtc(y, m, d, ACADEMIC_DAY_START_HOUR, 0, timeZone);
    if (windowStart >= endMs) break;
    const windowEnd = zonedTimeToUtc(y, m, d, ACADEMIC_DAY_END_HOUR, 0, timeZone);
    const overlap = Math.min(endMs, windowEnd) - Math.max(startMs, windowStart);
    if (overlap > 0) totalMs += overlap;
    cursor += DAY_MS;
  }
  return Math.round(totalMs / 60000);
}

function round(n: number): number {
  return Math.round(n);
}

function pct(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return round((part / whole) * 100);
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export interface PatternInsight {
  key: string;
  params: Record<string, string | number>;
}

export interface HourlyActivity {
  hour: number;
  departures: number;
  returns: number;
}

export interface WeekdayActivity {
  /** 0 = Sunday … 6 = Saturday. */
  weekday: number;
  trips: number;
  productiveMinutes: number;
}

export interface ReasonCount {
  category: ReasonCategory;
  trips: number;
  sharePct: number;
}

export interface ProductivePatterns {
  rangeDays: number;
  windowStart: string;
  windowEnd: string;
  completedTrips: number;
  totalTripMinutes: number;
  productiveMinutes: number;
  productiveSharePct: number;
  averageTripMinutes: number;
  averageProductiveMinutes: number;
  previousProductiveMinutes: number;
  trendPct: number | null;
  lateReturns: number;
  lateReturnRatePct: number;
  peakWindow: { startHour: number; endHour: number; departures: number } | null;
  hourly: HourlyActivity[];
  weekdays: WeekdayActivity[];
  topReasons: ReasonCount[];
  insights: PatternInsight[];
}

export interface ProductivePatternOptions {
  /** Look-back window in days (default 30, clamped 1–180). */
  days?: number;
  /** Restrict to one hostel; omit/null for the whole institution. */
  hostelId?: string | null;
  now?: Date;
}

function completedTrip(req: ExitRequest): { exitMs: number; returnMs: number; expectedMs: number } | null {
  if (!req.exitedAt || !req.returnedAt) return null;
  const exitMs = Date.parse(req.exitedAt);
  const returnMs = Date.parse(req.returnedAt);
  if (!Number.isFinite(exitMs) || !Number.isFinite(returnMs) || returnMs <= exitMs) return null;
  const expectedMs = Date.parse(req.expectedReturnAt);
  return { exitMs, returnMs, expectedMs: Number.isFinite(expectedMs) ? expectedMs : returnMs };
}

export function computeProductivePatterns(
  db: DemoDb,
  options: ProductivePatternOptions = {},
): ProductivePatterns {
  const now = options.now ?? new Date();
  const timeZone = db.institution.timezone || "Asia/Kolkata";
  const rangeDays = Math.min(180, Math.max(1, Math.round(options.days ?? 30)));
  const nowMs = now.getTime();
  const windowStartMs = nowMs - rangeDays * DAY_MS;
  const previousStartMs = nowMs - 2 * rangeDays * DAY_MS;
  const hostelId = options.hostelId ?? null;

  const scoped = db.requests.filter((r) => !hostelId || r.hostelId === hostelId);
  const currentTrips: { req: ExitRequest; exitMs: number; returnMs: number; expectedMs: number; productive: number }[] = [];
  let previousProductiveMinutes = 0;

  for (const req of scoped) {
    const trip = completedTrip(req);
    if (!trip || trip.returnMs > nowMs) continue;
    const productive = productiveMinutesBetween(req.exitedAt, req.returnedAt, timeZone);
    if (trip.exitMs >= windowStartMs) {
      currentTrips.push({ req, ...trip, productive });
    } else if (trip.exitMs >= previousStartMs) {
      previousProductiveMinutes += productive;
    }
  }

  const completedTrips = currentTrips.length;
  const totalTripMinutes = round(currentTrips.reduce((sum, t) => sum + (t.returnMs - t.exitMs) / 60000, 0));
  const productiveMinutes = currentTrips.reduce((sum, t) => sum + t.productive, 0);
  const productiveSharePct = pct(productiveMinutes, totalTripMinutes);
  const averageTripMinutes = completedTrips > 0 ? round(totalTripMinutes / completedTrips) : 0;
  const averageProductiveMinutes = completedTrips > 0 ? round(productiveMinutes / completedTrips) : 0;
  const trendPct =
    previousProductiveMinutes > 0
      ? round(((productiveMinutes - previousProductiveMinutes) / previousProductiveMinutes) * 100)
      : null;
  const lateReturns = currentTrips.filter((t) => t.returnMs > t.expectedMs).length;
  const lateReturnRatePct = pct(lateReturns, completedTrips);

  const hourly: HourlyActivity[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    departures: 0,
    returns: 0,
  }));
  const weekdays: WeekdayActivity[] = Array.from({ length: 7 }, (_, weekday) => ({
    weekday,
    trips: 0,
    productiveMinutes: 0,
  }));
  const reasonCounts = new Map<ReasonCategory, number>();

  for (const trip of currentTrips) {
    const dep = localDateParts(new Date(trip.exitMs), timeZone);
    const ret = localDateParts(new Date(trip.returnMs), timeZone);
    hourly[dep.hour].departures += 1;
    hourly[ret.hour].returns += 1;
    weekdays[dep.weekday].trips += 1;
    weekdays[dep.weekday].productiveMinutes += trip.productive;
    reasonCounts.set(trip.req.reasonCategory, (reasonCounts.get(trip.req.reasonCategory) ?? 0) + 1);
  }

  const topReasons: ReasonCount[] = Array.from(reasonCounts.entries())
    .map(([category, trips]) => ({ category, trips, sharePct: pct(trips, completedTrips) }))
    .sort((a, b) => b.trips - a.trips || a.category.localeCompare(b.category))
    .slice(0, 5);

  // Peak 2-hour departure window inside academic hours (08:00–18:00 local).
  let peakWindow: ProductivePatterns["peakWindow"] = null;
  for (let startHour = ACADEMIC_DAY_START_HOUR; startHour + 2 <= ACADEMIC_DAY_END_HOUR; startHour += 1) {
    let departures = 0;
    for (let h = startHour; h < startHour + 2; h += 1) departures += hourly[h].departures;
    if (departures > 0 && (!peakWindow || departures > peakWindow.departures)) {
      peakWindow = { startHour, endHour: startHour + 2, departures };
    }
  }

  const insights: PatternInsight[] = [];
  if (completedTrips === 0) {
    insights.push({ key: "patterns.insight.noData", params: {} });
  } else {
    insights.push({
      key: "patterns.insight.productiveShare",
      params: { percent: productiveSharePct },
    });
    if (peakWindow) {
      insights.push({
        key: "patterns.insight.peakWindow",
        params: {
          start: `${pad2(peakWindow.startHour)}:00`,
          end: `${pad2(peakWindow.endHour)}:00`,
          trips: peakWindow.departures,
        },
      });
    }
    if (topReasons[0]) {
      insights.push({
        key: "patterns.insight.topReason",
        params: { reasonKey: `reason.${topReasons[0].category}`, trips: topReasons[0].trips },
      });
    }
    const peakWeekday = weekdays.reduce(
      (best, cur) => (cur.trips > best.trips ? cur : best),
      weekdays[0],
    );
    if (peakWeekday.trips > 0) {
      insights.push({
        key: "patterns.insight.peakWeekday",
        params: { weekdayKey: `patterns.weekday.${peakWeekday.weekday}`, trips: peakWeekday.trips },
      });
    }
    if (lateReturns > 0) {
      insights.push({
        key: "patterns.insight.lateReturns",
        params: { percent: lateReturnRatePct, count: lateReturns },
      });
    }
    if (trendPct !== null) {
      const key =
        trendPct > 3
          ? "patterns.insight.trendUp"
          : trendPct < -3
            ? "patterns.insight.trendDown"
            : "patterns.insight.steady";
      insights.push({ key, params: { percent: Math.abs(trendPct) } });
    }
  }

  return {
    rangeDays,
    windowStart: new Date(windowStartMs).toISOString(),
    windowEnd: now.toISOString(),
    completedTrips,
    totalTripMinutes,
    productiveMinutes,
    productiveSharePct,
    averageTripMinutes,
    averageProductiveMinutes,
    previousProductiveMinutes,
    trendPct,
    lateReturns,
    lateReturnRatePct,
    peakWindow,
    hourly,
    weekdays,
    topReasons,
    insights,
  };
}

// ───────────────────────────── Watchtower digest ─────────────────────────────

export type WatchtowerLevel = "critical" | "attention" | "steady";
export type WatchtowerAlertLevel = "critical" | "attention";

export interface WatchtowerAlert {
  /** Translation key (watchtower.alert.*). */
  key: string;
  level: WatchtowerAlertLevel;
  count: number;
}

export interface HostelWatchtower {
  hostelId: string;
  hostelName: string;
  hostelCode: string;
  hostelType: Hostel["type"];
  level: WatchtowerLevel;
  occupancy: number;
  capacity: number;
  occupancyPct: number;
  activeWardens: number;
  activeStaff: number;
  pendingApprovals: number;
  overdueReturns: number;
  returnPending: number;
  openEmergencies: number;
  activeRequests: number;
  openComplaints: number;
  openMaintenance: number;
  alerts: WatchtowerAlert[];
}

export interface WatchtowerTotals {
  hostels: number;
  critical: number;
  attention: number;
  steady: number;
  openEmergencies: number;
  overdueReturns: number;
  pendingApprovals: number;
  returnPending: number;
  activeWardens: number;
  activeStaff: number;
}

export interface WatchtowerDigest {
  generatedAt: string;
  hostels: HostelWatchtower[];
  totals: WatchtowerTotals;
}

const LEVEL_RANK: Record<WatchtowerLevel, number> = { critical: 0, attention: 1, steady: 2 };

export function buildWatchtowerDigest(db: DemoDb, now: Date = new Date()): WatchtowerDigest {
  const activeProfileIds = new Set(db.profiles.filter((p) => p.status === "active").map((p) => p.id));
  const activeHostels = db.hostels.filter((h) => h.status === "active");

  const hostels: HostelWatchtower[] = activeHostels.map((hostel) => {
    const students = db.students.filter((s) => s.hostelId === hostel.id && s.status === "active");
    const requests = db.requests.filter((r) => r.hostelId === hostel.id);
    const pendingApprovals = requests.filter((r) => r.state === "PENDING").length;
    const overdueReturns = requests.filter((r) => r.state === "OVERDUE").length;
    const returnPending = requests.filter((r) => r.state === "RETURN_PENDING").length;
    const activeRequests = requests.filter((r) =>
      ["PENDING", "NEEDS_CLARIFICATION", "APPROVED", "EXIT_VERIFIED", "OVERDUE", "RETURN_PENDING"].includes(
        r.state,
      ),
    ).length;
    const openEmergencies = db.emergencyEvents.filter(
      (e) => e.hostelId === hostel.id && e.status === "open",
    ).length;
    const activeWardens = db.wardens.filter(
      (w) =>
        w.status === "active" &&
        w.hostelIds.includes(hostel.id) &&
        activeProfileIds.has(w.profileId),
    ).length;
    const activeStaff = db.staff.filter(
      (s: StaffMember) => s.hostelId === hostel.id && s.status === "active",
    ).length;
    const openComplaints = db.complaints.filter(
      (c) => c.hostelId === hostel.id && c.status !== "resolved",
    ).length;
    const openMaintenance = db.maintenance.filter(
      (m) => m.hostelId === hostel.id && m.status !== "resolved",
    ).length;

    const alerts: WatchtowerAlert[] = [];
    if (openEmergencies > 0) {
      alerts.push({ key: "watchtower.alert.emergency", level: "critical", count: openEmergencies });
    }
    if (overdueReturns > 0) {
      alerts.push({ key: "watchtower.alert.overdue", level: "critical", count: overdueReturns });
    }
    if (returnPending > 0) {
      alerts.push({ key: "watchtower.alert.returnPending", level: "attention", count: returnPending });
    }
    if (pendingApprovals > 0) {
      alerts.push({ key: "watchtower.alert.pending", level: "attention", count: pendingApprovals });
    }
    if (activeWardens === 0) {
      alerts.push({ key: "watchtower.alert.noWardens", level: "attention", count: 0 });
    }
    if (activeStaff === 0) {
      alerts.push({ key: "watchtower.alert.noStaff", level: "attention", count: 0 });
    }
    const level: WatchtowerLevel = alerts.some((a) => a.level === "critical")
      ? "critical"
      : alerts.length > 0
        ? "attention"
        : "steady";

    return {
      hostelId: hostel.id,
      hostelName: hostel.name,
      hostelCode: hostel.code,
      hostelType: hostel.type,
      level,
      occupancy: students.length,
      capacity: hostel.capacity,
      occupancyPct: pct(students.length, hostel.capacity),
      activeWardens,
      activeStaff,
      pendingApprovals,
      overdueReturns,
      returnPending,
      openEmergencies,
      activeRequests,
      openComplaints,
      openMaintenance,
      alerts,
    };
  });

  hostels.sort(
    (a, b) => LEVEL_RANK[a.level] - LEVEL_RANK[b.level] || a.hostelName.localeCompare(b.hostelName),
  );

  const totals: WatchtowerTotals = {
    hostels: hostels.length,
    critical: hostels.filter((h) => h.level === "critical").length,
    attention: hostels.filter((h) => h.level === "attention").length,
    steady: hostels.filter((h) => h.level === "steady").length,
    openEmergencies: hostels.reduce((sum, h) => sum + h.openEmergencies, 0),
    overdueReturns: hostels.reduce((sum, h) => sum + h.overdueReturns, 0),
    pendingApprovals: hostels.reduce((sum, h) => sum + h.pendingApprovals, 0),
    returnPending: hostels.reduce((sum, h) => sum + h.returnPending, 0),
    activeWardens: hostels.reduce((sum, h) => sum + h.activeWardens, 0),
    activeStaff: hostels.reduce((sum, h) => sum + h.activeStaff, 0),
  };

  return { generatedAt: now.toISOString(), hostels, totals };
}

// ───────────────────────────── Module helpers used by UI ─────────────────────────────

export function pendingCanteenOrders(orders: CanteenOrder[]): CanteenOrder[] {
  return orders
    .filter((o) => o.status === "placed" || o.status === "preparing" || o.status === "ready")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function activePrintJobs(jobs: PrintJob[]): PrintJob[] {
  return jobs
    .filter((j) => j.status === "submitted" || j.status === "printing" || j.status === "ready")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function availableMenu(menu: CanteenMenuItem[]): CanteenMenuItem[] {
  return [...menu]
    .filter((m) => m.available)
    .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
}
