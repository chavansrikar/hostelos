import { describe, expect, it } from "vitest";
import { generateDemoDb } from "@/lib/data/seed";
import {
  computeAlerts,
  computeHistoricalStats,
  getAcademicSplit,
  getActiveDays,
  getDepartmentRange,
  getEmergencyTypeDistribution,
  getPeakPeriods,
  getRepeatRequesters,
  getReturnDelayStats,
  getRoomPatterns,
  getTimeOutsideMetrics,
  getTrendSeriesRange,
  getWeekdayWeekend,
  isHomeDestination,
} from "../analytics";
import { buildOwnerIntelligence, compareMetric, formatDelta } from "../insights";
import { buildReportPdf, escapePdfText } from "../pdf";
import {
  eachDateKeyInRange,
  formatRangeSpan,
  isValidDateKey,
  previousRange,
  RANGE_PRESETS,
  resolveDateRange,
} from "../ranges";
import {
  buildGenericReport,
  genericReportToCsv,
  genericReportToPdf,
  REPORT_KINDS,
  reportKindRange,
} from "../reports";
import { parseCsvLine } from "../csv";
import type { DemoDb } from "../types";

const NOW = new Date("2026-12-28T10:00:00.000Z"); // 15:30 IST
const TZ = "Asia/Kolkata";

function fresh(): DemoDb {
  return structuredClone(generateDemoDb(NOW));
}

describe("date ranges (RNG-01..RNG-03)", () => {
  it("RNG-01 preset boundaries are timezone-aware calendar days", () => {
    // 2026-12-28 15:30 IST → local midnight is 2026-12-27T18:30Z, end is 2026-12-28T18:29:59.999Z
    const today = resolveDateRange("today", NOW, TZ);
    expect(today.fromKey).toBe("2026-12-28");
    expect(today.toKey).toBe("2026-12-28");
    expect(today.from.toISOString()).toBe("2026-12-27T18:30:00.000Z");
    expect(today.to.toISOString()).toBe("2026-12-28T18:29:59.999Z");
    expect(today.from.getTime()).toBeLessThanOrEqual(NOW.getTime());
    expect(today.to.getTime()).toBeGreaterThanOrEqual(NOW.getTime());

    const yesterday = resolveDateRange("yesterday", NOW, TZ);
    expect(yesterday.fromKey).toBe("2026-12-27");
    expect(yesterday.toKey).toBe("2026-12-27");

    const last7 = resolveDateRange("last7", NOW, TZ);
    expect([last7.fromKey, last7.toKey]).toEqual(["2026-12-22", "2026-12-28"]);
    const last30 = resolveDateRange("last30", NOW, TZ);
    expect([last30.fromKey, last30.toKey]).toEqual(["2026-11-29", "2026-12-28"]);

    const curMonth = resolveDateRange("current_month", NOW, TZ);
    expect([curMonth.fromKey, curMonth.toKey]).toEqual(["2026-12-01", "2026-12-28"]);
    const prevMonth = resolveDateRange("previous_month", NOW, TZ);
    expect([prevMonth.fromKey, prevMonth.toKey]).toEqual(["2026-11-01", "2026-11-30"]);

    const semester = resolveDateRange("semester", NOW, TZ);
    expect([semester.fromKey, semester.toKey]).toEqual(["2026-07-01", "2026-12-28"]);
    // January falls in the even (Jan–Jun) semester.
    const janSem = resolveDateRange("semester", new Date("2026-02-10T06:00:00.000Z"), TZ);
    expect([janSem.fromKey, janSem.toKey]).toEqual(["2026-01-01", "2026-02-10"]);

    expect(RANGE_PRESETS).toContain("custom");
    expect(RANGE_PRESETS).toHaveLength(8);
  });

  it("RNG-02 custom ranges validate, swap reversed inputs and fall back safely", () => {
    const custom = resolveDateRange("custom", NOW, TZ, { from: "2026-12-10", to: "2026-12-05" });
    expect([custom.fromKey, custom.toKey]).toEqual(["2026-12-05", "2026-12-10"]);
    expect(custom.preset).toBe("custom");
    expect(custom.label).toContain("Custom");
    // Invalid strings fall back to today's boundaries, never throw.
    const bad = resolveDateRange("custom", NOW, TZ, { from: "not-a-date", to: "2026-02-31" });
    expect([bad.fromKey, bad.toKey]).toEqual(["2026-12-28", "2026-12-28"]);
    expect(isValidDateKey("2026-02-29")).toBe(false);
    expect(isValidDateKey("2028-02-29")).toBe(true);
    expect(isValidDateKey("2026-13-01")).toBe(false);
    // Single provided date becomes a one-day custom range.
    const one = resolveDateRange("custom", NOW, TZ, { from: "2026-12-10" });
    expect([one.fromKey, one.toKey]).toEqual(["2026-12-10", "2026-12-10"]);
    expect(eachDateKeyInRange(custom)).toHaveLength(6);
    expect(formatRangeSpan("2026-12-05", "2026-12-10", TZ)).toContain("–");
  });

  it("RNG-03 previous period comparisons are correct per preset", () => {
    const last7 = resolveDateRange("last7", NOW, TZ);
    const prev7 = previousRange(last7, TZ);
    expect([prev7.fromKey, prev7.toKey]).toEqual(["2026-12-15", "2026-12-21"]);
    expect(eachDateKeyInRange(prev7)).toHaveLength(7);

    const last30 = resolveDateRange("last30", NOW, TZ);
    const prev30 = previousRange(last30, TZ);
    expect([prev30.fromKey, prev30.toKey]).toEqual(["2026-10-30", "2026-11-28"]);
    expect(eachDateKeyInRange(prev30)).toHaveLength(30);

    const today = resolveDateRange("today", NOW, TZ);
    expect(previousRange(today, TZ).fromKey).toBe("2026-12-27");

    const curMonth = resolveDateRange("current_month", NOW, TZ);
    const prevMonthFromCur = previousRange(curMonth, TZ);
    expect([prevMonthFromCur.fromKey, prevMonthFromCur.toKey]).toEqual(["2026-11-01", "2026-11-30"]);

    const prevMonth = resolveDateRange("previous_month", NOW, TZ);
    const prevOfPrev = previousRange(prevMonth, TZ);
    expect([prevOfPrev.fromKey, prevOfPrev.toKey]).toEqual(["2026-10-01", "2026-10-31"]);

    const sem = resolveDateRange("semester", NOW, TZ);
    const prevSem = previousRange(sem, TZ);
    expect([prevSem.fromKey, prevSem.toKey]).toEqual(["2026-01-01", "2026-06-30"]);

    const custom = resolveDateRange("custom", NOW, TZ, { from: "2026-12-05", to: "2026-12-10" });
    const prevCustom = previousRange(custom, TZ);
    expect([prevCustom.fromKey, prevCustom.toKey]).toEqual(["2026-11-29", "2026-12-04"]);

    // Timezone boundary: 2026-12-28T19:00Z is already 29 Dec in IST but still 28 Dec in UTC.
    const istToday = resolveDateRange("today", new Date("2026-12-28T19:00:00.000Z"), TZ);
    expect(istToday.fromKey).toBe("2026-12-29");
    expect(istToday.from.toISOString()).toBe("2026-12-28T18:30:00.000Z");
    const utcToday = resolveDateRange("today", new Date("2026-12-28T19:00:00.000Z"), "UTC");
    expect(utcToday.fromKey).toBe("2026-12-28");
  });
});

describe("range analytics (AN-10..AN-14)", () => {
  it("AN-10 computeHistoricalStats matches direct counts over a range", () => {
    const db = fresh();
    const range = resolveDateRange("last7", NOW, TZ);
    const stats = computeHistoricalStats(db, range.from, range.to);
    const fromMs = range.from.getTime();
    const toMs = range.to.getTime();
    const inR = (iso: string | null) => !!iso && new Date(iso).getTime() >= fromMs && new Date(iso).getTime() <= toMs;
    expect(stats.requests).toBe(db.requests.filter((r) => inR(r.submittedAt)).length);
    expect(stats.departures).toBe(db.events.filter((e) => e.type === "EXIT_VERIFIED" && inR(e.occurredAt)).length);
    expect(stats.returns).toBe(db.events.filter((e) => e.type === "RETURN_VERIFIED" && inR(e.occurredAt)).length);
    expect(stats.overdueFlags).toBe(db.events.filter((e) => e.type === "OVERDUE_FLAGGED" && inR(e.occurredAt)).length);
    expect(stats.totalDays).toBe(7);
    expect(stats.activeDays).toBeLessThanOrEqual(7);
    expect(stats.requests).toBeGreaterThan(0);
    expect(stats.approved + stats.rejected).toBe(stats.decided);
    expect(stats.lateReturns + stats.onTimeReturns).toBe(stats.returnedTrips);
    // Hostel scoping narrows the numbers.
    const scoped = computeHistoricalStats(db, range.from, range.to, ["h-kaveri"]);
    const expectedScoped = db.requests.filter((r) => r.hostelId === "h-kaveri" && inR(r.submittedAt)).length;
    expect(scoped.requests).toBe(expectedScoped);
    expect(scoped.requests).toBeLessThanOrEqual(stats.requests);
    // An empty range reports zeros, not fabricated activity.
    const emptyRange = resolveDateRange("custom", NOW, TZ, { from: "2020-01-01", to: "2020-01-01" });
    const empty = computeHistoricalStats(db, emptyRange.from, emptyRange.to);
    expect(empty.requests).toBe(0);
    expect(empty.departures).toBe(0);
    expect(empty.activeDays).toBe(0);
    expect(empty.avgTimeOutsideMinutes).toBe(0);
  });

  it("AN-11 trend series, academic split, time outside, peaks, active days", () => {
    const db = fresh();
    const range = resolveDateRange("last30", NOW, TZ);
    const stats = computeHistoricalStats(db, range.from, range.to);
    const series = getTrendSeriesRange(db, range.from, range.to);
    expect(series).toHaveLength(30);
    expect(series[0].date).toBe("2026-11-29");
    expect(series.at(-1)?.date).toBe("2026-12-28");
    expect(series.reduce((s, p) => s + p.requests, 0)).toBe(stats.requests);
    expect(series.reduce((s, p) => s + p.returns, 0)).toBe(stats.returns);

    const academic = getAcademicSplit(db, range.from, range.to);
    expect(academic.academic + academic.other).toBe(stats.requests);
    expect(academic.academic).toBe(stats.academicRequests);
    expect(academic.bySubcategory.reduce((s, x) => s + x.count, 0)).toBe(academic.academic);
    expect(academic.bySubcategory.length).toBeGreaterThan(0);

    const outside = getTimeOutsideMetrics(db, range.from, range.to);
    expect(outside.trips).toBe(stats.completedTrips);
    expect(outside.avgMinutes).toBe(stats.avgTimeOutsideMinutes);
    expect(outside.longestMinutes).toBeGreaterThanOrEqual(outside.medianMinutes);
    expect(outside.medianMinutes).toBeGreaterThanOrEqual(0);

    const delay = getReturnDelayStats(db, range.from, range.to);
    expect(delay.returned).toBe(stats.returnedTrips);
    expect(delay.late).toBe(stats.lateReturns);
    expect(delay.latePct).toBe(stats.lateReturnPct);

    const peaks = getPeakPeriods(db, range.from, range.to);
    expect(peaks.departures).toHaveLength(24);
    expect(peaks.returns).toHaveLength(24);
    expect(peaks.departures.reduce((s, b) => s + b.count, 0)).toBe(stats.departures);
    expect(peaks.returns.reduce((s, b) => s + b.count, 0)).toBe(stats.returns);
    if (peaks.peakDeparture) {
      for (const b of peaks.departures) expect(peaks.peakDeparture.count).toBeGreaterThanOrEqual(b.count);
    }

    const active = getActiveDays(db, range.from, range.to);
    expect(active.totalDays).toBe(30);
    expect(active.activeDays).toBe(stats.activeDays);
    expect(active.activeKeys.length).toBe(active.activeDays);
  });

  it("AN-13 repeat requester intelligence explains exits, reasons, destinations and home visits", () => {
    const db = fresh();
    const range = resolveDateRange("last30", NOW, TZ);
    expect(isHomeDestination("Home — Warangal")).toBe(true);
    expect(isHomeDestination("Hometown — Nalgonda")).toBe(true);
    expect(isHomeDestination("Native place — Karimnagar")).toBe(true);
    expect(isHomeDestination("Village — Siddipet")).toBe(true);
    expect(isHomeDestination("Uppal Market")).toBe(false);
    expect(isHomeDestination("College main block, exam cell")).toBe(false);
    expect(isHomeDestination(null)).toBe(false);

    const repeats = getRepeatRequesters(db, range.from, range.to, undefined, 2, 20);
    const student = repeats.top.find((r) => r.studentId === "stu-004");
    expect(student).toBeDefined();
    expect(student!.count).toBeGreaterThanOrEqual(6);
    expect(student!.homeVisits).toBeGreaterThanOrEqual(3);
    expect(student!.homeReasons).toContain("Mother is unwell; going home for the night.");
    expect(student!.homeReasons).toContain("Family function at home this evening.");
    expect(student!.homeReasons).toContain("Father met with a minor accident; need to go home immediately.");
    expect(student!.overdueCount).toBeGreaterThanOrEqual(1);
    expect(student!.categoryBreakdown.find((c) => c.category === "family")?.count).toBeGreaterThanOrEqual(3);
    expect(student!.topCategory).not.toBeNull();
    expect(student!.topDestinations.some((d) => d.destination === "Home — Warangal" && d.count >= 3)).toBe(true);
    expect(student!.latestReason.length).toBeGreaterThan(0);
    expect(student!.latestDestination.length).toBeGreaterThan(0);
    expect(student!.lastRequestAt).toBeTruthy();

    const kishna = repeats.top.find((r) => r.studentId === "stu-090");
    expect(kishna?.homeVisits).toBeGreaterThanOrEqual(2);
    expect(kishna?.homeReasons).toContain("Family function at home this evening.");
    const localOnly = repeats.top.find((r) => r.studentId === "stu-020");
    expect(localOnly?.count).toBeGreaterThanOrEqual(5);
    expect(localOnly?.overdueCount).toBeGreaterThanOrEqual(1);

    expect(repeats.repeatHomeVisits).toBeGreaterThanOrEqual(7);
    for (const row of repeats.top) {
      expect(row.categoryBreakdown.reduce((s, c) => s + c.count, 0)).toBe(row.count);
      expect(row.topDestinations.length).toBeLessThanOrEqual(3);
      expect(row.homeVisits).toBeLessThanOrEqual(row.count);
      expect(row.homeReasons.length).toBeLessThanOrEqual(row.homeVisits);
      expect(row.overdueCount).toBeLessThanOrEqual(row.count);
    }
    // A minimum threshold above the seeded repeat count yields no repeaters.
    const none = getRepeatRequesters(db, range.from, range.to, undefined, 99);
    expect(none.repeatStudents).toBe(0);
    expect(none.top).toEqual([]);
  });

  it("AN-12 repeat requesters, weekday vs weekend, rooms and department patterns stay factual", () => {
    const db = fresh();
    const range = resolveDateRange("last30", NOW, TZ);
    const stats = computeHistoricalStats(db, range.from, range.to);
    const repeats = getRepeatRequesters(db, range.from, range.to);
    expect(repeats.repeatRequests).toBeLessThanOrEqual(stats.requests);
    expect(repeats.repeatStudents).toBeLessThanOrEqual(repeats.totalRequesters);
    for (const row of repeats.top) expect(row.count).toBeGreaterThanOrEqual(2);

    const split = getWeekdayWeekend(db, range.from, range.to);
    expect(split.weekday.requests + split.weekend.requests).toBe(stats.requests);
    expect(split.weekday.days + split.weekend.days).toBe(stats.totalDays);
    expect(split.weekday.departures + split.weekend.departures).toBe(stats.departures);
    expect(split.weekday.returns + split.weekend.returns).toBe(stats.returns);

    const rooms = getRoomPatterns(db, range.from, range.to);
    expect(rooms.length).toBeGreaterThan(0);
    expect(rooms.length).toBeLessThanOrEqual(10);
    for (let i = 1; i < rooms.length; i++) {
      expect(rooms[i - 1].requests).toBeGreaterThanOrEqual(rooms[i].requests);
    }
    for (const room of rooms) expect(room.requests).toBeGreaterThan(0);

    const depts = getDepartmentRange(db, range.from, range.to);
    expect(depts.length).toBeGreaterThan(0);
    for (const d of depts) expect(d.students).toBeGreaterThan(0);
    const scopedDepts = getDepartmentRange(db, range.from, range.to, ["h-kaveri"]);
    expect(scopedDepts.reduce((s, d) => s + d.students, 0)).toBeLessThanOrEqual(
      depts.reduce((s, d) => s + d.students, 0),
    );
  });

  it("AN-13 emergency distribution and alerts include unresolved emergencies", () => {
    const db = fresh();
    const range = resolveDateRange("today", NOW, TZ);
    const dist = getEmergencyTypeDistribution(db, range.from, range.to);
    const events = db.emergencyEvents.filter(
      (e) => new Date(e.createdAt).getTime() >= range.from.getTime() && new Date(e.createdAt).getTime() <= range.to.getTime(),
    );
    expect(dist.reduce((s, x) => s + x.count, 0)).toBe(events.length);
    const alerts = computeAlerts(db, NOW);
    const emergencyAlerts = alerts.filter((a) => a.kind === "emergency");
    expect(emergencyAlerts.length).toBeGreaterThan(0);
    expect(emergencyAlerts.some((a) => a.href === "/owner/emergencies")).toBe(true);
  });
});

describe("owner intelligence (INS-01..INS-03)", () => {
  it("INS-01 comparisons and factual insights carry numbers + previous-period context", () => {
    const db = fresh();
    const range = resolveDateRange("last7", NOW, TZ);
    const intel = buildOwnerIntelligence(db, range, NOW);
    expect(intel.current).toEqual(computeHistoricalStats(db, range.from, range.to));
    expect(intel.comparisonRange.fromKey).toBe("2026-12-15");
    expect(intel.comparisonRange.toKey).toBe("2026-12-21");
    expect(intel.previous.requests).toBeGreaterThanOrEqual(0);
    expect(intel.comparisons.find((c) => c.key === "requests")?.current).toBe(intel.current.requests);
    expect(intel.comparisons.find((c) => c.key === "requests")?.previous).toBe(intel.previous.requests);
    // Every insight has numeric content and the word "period" or "day"/"request" context.
    expect(intel.insights.length).toBeGreaterThanOrEqual(8);
    for (const insight of intel.insights) {
      expect(insight.title.length).toBeGreaterThan(3);
      expect(insight.detail.length).toBeGreaterThan(3);
      expect(`${insight.title} ${insight.detail}`).toMatch(/\d/);
    }
    const requestsInsight = intel.insights.find((i) => i.id === "requests")!;
    expect(requestsInsight.title).toContain(String(intel.current.requests));
    expect(requestsInsight.detail).toContain(`Previous period: ${intel.previous.requests}`);
    // Actionable intelligence references real pending/emergency work.
    expect(intel.actions.some((a) => a.id === "pending-approvals")).toBe(true);
    const emergAction = intel.actions.find((a) => a.id === "open-emergencies");
    expect(emergAction?.href).toBe("/owner/emergencies");
    // No punitive/accusatory language anywhere.
    const copy = JSON.stringify(intel);
    expect(copy).not.toMatch(/risk score|suspect|accus|punish|rank/i);
    // Scoped to one hostel.
    const scoped = buildOwnerIntelligence(db, range, NOW, ["h-kaveri"]);
    expect(scoped.current.requests).toBeLessThanOrEqual(intel.current.requests);
    expect(scoped.rooms.every((r) => r.hostelId === "h-kaveri")).toBe(true);
  });

  it("INS-02 empty range reports no activity without fabricating insights", () => {
    const db = fresh();
    const range = resolveDateRange("custom", NOW, TZ, { from: "2020-01-01", to: "2020-01-01" });
    const intel = buildOwnerIntelligence(db, range, NOW);
    expect(intel.current.requests).toBe(0);
    expect(intel.insights.find((i) => i.id === "requests")?.title).toContain("No exit requests");
    expect(intel.insights.find((i) => i.id === "peaks")?.title).toContain("No verified departures");
    expect(intel.insights.find((i) => i.id === "active-days")?.title).toContain("0 of 1 day");
    expect(intel.actions.some((a) => a.id.startsWith("supervision"))).toBe(false);
    expect(intel.actions.some((a) => a.id === "late-returns")).toBe(false);
  });

  it("INS-03 compareMetric / formatDelta handle zero baselines and direction", () => {
    const up = compareMetric("requests", "Requests", 12, 8);
    expect(up).toMatchObject({ deltaPct: 50, direction: "up" });
    expect(formatDelta(up)).toBe("+50% vs previous period (was 8)");
    const down = compareMetric("requests", "Requests", 5, 10);
    expect(down).toMatchObject({ deltaPct: -50, direction: "down" });
    expect(formatDelta(down)).toBe("-50% vs previous period (was 10)");
    const newActivity = compareMetric("requests", "Requests", 3, 0);
    expect(newActivity.deltaPct).toBeNull();
    expect(formatDelta(newActivity)).toBe("new vs previous period (was 0)");
    const flat = compareMetric("requests", "Requests", 4, 4);
    expect(flat).toMatchObject({ deltaPct: 0, direction: "flat" });
    expect(formatDelta(flat)).toBe("no change vs previous period");
    const zero = compareMetric("requests", "Requests", 0, 0);
    expect(zero.deltaPct).toBe(0);
  });
});

describe("extended reports + PDF (REP-01..REP-04)", () => {
  const range = resolveDateRange("last30", NOW, TZ);

  it("REP-01 every report kind builds columns, rows, observations and a distribution", () => {
    const db = fresh();
    expect(REPORT_KINDS).toHaveLength(9);
    for (const kind of REPORT_KINDS) {
      const report = buildGenericReport(db, { kind, range, now: NOW });
      expect(report.kind).toBe(kind);
      expect(report.title.length).toBeGreaterThan(3);
      expect(report.columns.length).toBeGreaterThan(2);
      expect(report.generatedAt).toBe(NOW.toISOString());
      expect(report.timezone).toBe(TZ);
      expect(report.rangeLabel.length).toBeGreaterThan(0);
      expect(report.observations.length).toBeGreaterThanOrEqual(5);
      expect(report.observations.join(" ")).toMatch(/\d/);
      for (const row of report.rows) {
        for (const col of report.columns) {
          expect(row).toHaveProperty(col.key);
        }
      }
      // CSV header matches columns and every row parses to the same cell count.
      const csv = genericReportToCsv(report);
      const lines = csv.trimEnd().split("\r\n");
      expect(parseCsvLine(lines[0])).toEqual(report.columns.map((c) => c.label));
      for (const line of lines.slice(1)) {
        expect(parseCsvLine(line)).toHaveLength(report.columns.length);
      }
    }
  });

  it("REP-02 operational and specialised reports are consistent with the underlying data", () => {
    const db = fresh();
    const stats = computeHistoricalStats(db, range.from, range.to);
    for (const kind of ["daily", "weekly", "monthly"] as const) {
      const report = buildGenericReport(db, { kind, range, now: NOW });
      expect(report.totals.requests).toBe(stats.requests);
      expect(report.totals.departures).toBe(stats.departures);
      expect(report.totals.returns).toBe(stats.returns);
      expect(report.rows.reduce((s, r) => s + Number(r.requests), 0)).toBe(stats.requests);
      expect(report.categoryDistribution.reduce((s, c) => s + c.count, 0)).toBe(stats.requests);
    }
    const student = buildGenericReport(db, { kind: "student", range, now: NOW });
    expect(student.totals.requests).toBe(stats.requests);
    expect(student.rows.length).toBe(stats.uniqueStudents);
    expect(student.rows.every((r) => Number(r.requests) >= 1)).toBe(true);
    expect(student.rows.reduce((s, r) => s + Number(r.requests), 0)).toBe(stats.requests);

    const room = buildGenericReport(db, { kind: "room", range, now: NOW });
    expect(room.rows.length).toBeGreaterThan(0);
    expect(room.totals.requests).toBe(stats.requests);

    const warden = buildGenericReport(db, { kind: "warden", range, now: NOW });
    expect(warden.rows.length).toBe(db.wardens.filter((w) => w.status === "active").length);
    expect(warden.totals.decisions).toBe(stats.decided);
    expect(warden.totals.pendingNow).toBe(stats.pendingNow);

    const academic = buildGenericReport(db, { kind: "academic", range, now: NOW });
    expect(academic.rows.length).toBe(stats.academicRequests);
    expect(academic.categoryDistribution.reduce((s, c) => s + c.count, 0)).toBe(stats.academicRequests);
    for (const row of academic.rows) {
      expect(["Academic", "College work", "Library", "Lab", "Exam"]).toContain(row.category);
    }

    const overdue = buildGenericReport(db, { kind: "overdue", range, now: NOW });
    expect(overdue.rows.length).toBeGreaterThan(0);
    expect(overdue.rows.every((r) => typeof r.status === "string")).toBe(true);
    expect(overdue.totals.records).toBe(overdue.rows.length);

    const emergency = buildGenericReport(db, { kind: "emergency", range, now: NOW });
    expect(emergency.totals.reported).toBe(emergency.rows.length);
    expect(emergency.rows.every((r) => ["medical", "family", "safety", "contact_warden"].includes(String(r.type)))).toBe(true);
    expect(emergency.categoryDistribution.reduce((s, c) => s + c.count, 0)).toBe(emergency.rows.length);

    // Scoping: a single hostel's report never includes another hostel's rows except emergency text.
    const scoped = buildGenericReport(db, { kind: "student", range, hostelIds: ["h-godavari"], now: NOW });
    expect(scoped.rows.every((r) => r.hostel === "Godavari Boys Hostel")).toBe(true);
    expect(scoped.totals.requests).toBe(
      computeHistoricalStats(db, range.from, range.to, ["h-godavari"]).requests,
    );
  });

  it("REP-03 per-kind default ranges are timezone-aware and valid", () => {
    expect(reportKindRange("daily", NOW, TZ).fromKey).toBe("2026-12-28");
    expect(reportKindRange("weekly", NOW, TZ).fromKey).toBe("2026-12-22");
    expect(reportKindRange("monthly", NOW, TZ).fromKey).toBe("2026-12-01");
    expect(reportKindRange("student", NOW, TZ).fromKey).toBe("2026-11-29");
    expect(reportKindRange("daily", NOW, TZ).toKey).toBe("2026-12-28");
  });

  it("REP-04 PDF output is structurally valid, multi-page when large, and escapes text", () => {
    const db = fresh();
    const student = buildGenericReport(db, { kind: "student", range, now: NOW });
    const pdf = genericReportToPdf(student);
    expect(pdf.startsWith("%PDF-1.4\n")).toBe(true);
    expect(pdf.endsWith("%%EOF\n")).toBe(true);
    expect(pdf).toContain("/Type /Catalog");
    expect(pdf).toContain("/Type /Pages");
    expect(pdf).toContain("/BaseFont /Helvetica");
    expect(pdf).toContain("HOSTELOS");
    // startxref points exactly at the xref table.
    const m = /startxref\n(\d+)\n%%EOF\n$/.exec(pdf);
    expect(m).toBeTruthy();
    const xrefOffset = Number(m![1]);
    expect(pdf.slice(xrefOffset, xrefOffset + 4)).toBe("xref");
    // Every object starts with "<n> 0 obj".
    const objectCount = Number(/trailer\n<< \/Size (\d+)/.exec(pdf)?.[1]);
    expect(objectCount).toBeGreaterThan(5);
    for (let i = 1; i < objectCount; i++) {
      expect(pdf).toContain(`\n${i} 0 obj\n`);
      expect(pdf).toContain(`\n${i} 0 obj\n`);
    }
    // Long rows cause pagination.
    const big = buildReportPdf({
      title: "Big report",
      generatedAt: NOW.toISOString(),
      columns: [{ key: "a", label: "A" }, { key: "b", label: "B" }],
      rows: Array.from({ length: 120 }, (_, i) => ({ a: `row ${i}`, b: `value ${i}` })),
      observations: ["Many rows."],
    });
    const pages = (big.match(/\/Type \/Page\b/g) ?? []).length;
    expect(pages).toBeGreaterThan(1);
    expect(big).toContain("page 2 of");
    // Escaping: backslash and parentheses are escaped for PDF literal strings.
    expect(escapePdfText("He said (hi) \\ ok")).toBe("He said \\(hi\\) \\\\ ok");
    const pdfEsc = buildReportPdf({
      title: "Esc (test)",
      generatedAt: NOW.toISOString(),
      columns: [{ key: "a", label: "A" }],
      rows: [{ a: "x (y) \\ z" }],
    });
    expect(pdfEsc).toContain("\\(test\\)");
    expect(pdfEsc).toContain("x \\(y\\) \\\\ z");
    // Empty rows still produce a valid document explaining there are no records.
    const empty = buildReportPdf({
      title: "Empty",
      generatedAt: NOW.toISOString(),
      columns: [{ key: "a", label: "A" }],
      rows: [],
    });
    expect(empty.startsWith("%PDF-1.4\n")).toBe(true);
    expect(empty).toContain("No records in this period.");
  });
});
