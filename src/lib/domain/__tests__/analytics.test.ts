import { describe, expect, it } from "vitest";
import { generateDemoDb } from "@/lib/data/seed";
import {
  computeAlerts,
  computeOverview,
  getApprovalMetrics,
  getDepartmentComparison,
  getHostelSummaries,
  getLateReturnSummary,
  getOccupancyTrend,
  getReasonDistribution,
  getTrendSeries,
} from "../analytics";
import { parseCsvLine, toCsv } from "../csv";
import { buildReport, reportRange } from "../reports";
import {
  addMinutes,
  dateKeyInTz,
  formatDuration,
  formatSmartDateTime,
  isTodayInTz,
  minutesBetween,
  minutesLate,
  startOfZonedDayUtc,
  timeKeyInTz,
  zonedDateTimeToUtc,
  zonedParts,
} from "../time";
import type { DemoDb, ExitRequest, MovementEvent } from "../types";

const NOW = new Date("2026-12-28T10:00:00.000Z"); // 15:30 IST
const TZ = "Asia/Kolkata";

function makeReq(id: string, studentId: string, hostelId: string, overrides: Partial<ExitRequest>): ExitRequest {
  return {
    id,
    studentId,
    hostelId,
    destination: "Test destination",
    reasonCategory: "personal",
    reasonText: "Test reason for going out",
    expectedReturnAt: addMinutes(NOW, 120),
    notes: "",
    hasPhotoEvidence: false,
    isEmergency: false,
    state: "PENDING",
    version: 1,
    createdAt: addMinutes(NOW, -60),
    updatedAt: addMinutes(NOW, -60),
    submittedAt: addMinutes(NOW, -60),
    decidedAt: null,
    decidedBy: null,
    decisionNote: null,
    exitedAt: null,
    exitedVerifiedBy: null,
    returnConfirmedAt: null,
    returnedAt: null,
    returnVerifiedBy: null,
    overdueFlaggedAt: null,
    cancelledAt: null,
    cancelReason: null,
    clarificationNote: null,
    clarificationRequestedAt: null,
    correctedFields: {},
    ...overrides,
  };
}

function makeEvent(id: string, req: ExitRequest, type: MovementEvent["type"], occurredAt: string): MovementEvent {
  return {
    id,
    requestId: req.id,
    studentId: req.studentId,
    hostelId: req.hostelId,
    type,
    actorProfileId: "p-warden-1",
    actorRole: "warden",
    actorName: "Lakshmi Devi",
    occurredAt,
    note: null,
    metadata: {},
  };
}

function fixtureDb(): DemoDb {
  const db = generateDemoDb(NOW);
  const r1 = makeReq("r1", "stu-001", "h-kaveri", {
    state: "PENDING",
    reasonCategory: "medical",
    submittedAt: addMinutes(NOW, -30),
  });
  const r2 = makeReq("r2", "stu-002", "h-godavari", {
    state: "EXIT_VERIFIED",
    reasonCategory: "academic",
    submittedAt: addMinutes(NOW, -90),
    decidedAt: addMinutes(NOW, -70),
    exitedAt: addMinutes(NOW, -60),
  });
  const r3 = makeReq("r3", "stu-004", "h-kaveri", {
    state: "OVERDUE",
    reasonCategory: "medical",
    submittedAt: addMinutes(NOW, -200),
    decidedAt: addMinutes(NOW, -180),
    exitedAt: addMinutes(NOW, -170),
    expectedReturnAt: addMinutes(NOW, -30),
    overdueFlaggedAt: addMinutes(NOW, -28),
  });
  const r4 = makeReq("r4", "stu-005", "h-kaveri", {
    state: "RETURN_PENDING",
    reasonCategory: "personal",
    submittedAt: addMinutes(NOW, -240),
    decidedAt: addMinutes(NOW, -220),
    exitedAt: addMinutes(NOW, -210),
    expectedReturnAt: addMinutes(NOW, -20),
    returnConfirmedAt: addMinutes(NOW, -5),
  });
  const r5 = makeReq("r5", "stu-006", "h-kaveri", {
    state: "RETURNED",
    reasonCategory: "personal",
    submittedAt: addMinutes(NOW, -600),
    decidedAt: addMinutes(NOW, -590),
    exitedAt: addMinutes(NOW, -580),
    expectedReturnAt: addMinutes(NOW, -420),
    returnedAt: addMinutes(NOW, -390), // 30 min late
    overdueFlaggedAt: addMinutes(NOW, -418),
  });
  const r6 = makeReq("r6", "stu-007", "h-kaveri", {
    state: "REJECTED",
    reasonCategory: "other",
    submittedAt: addMinutes(NOW, -300),
    decidedAt: addMinutes(NOW, -290),
    decisionNote: "No",
  });
  const rYesterday = makeReq("r7", "stu-008", "h-kaveri", {
    state: "RETURNED",
    reasonCategory: "academic",
    submittedAt: addMinutes(NOW, -1500),
    decidedAt: addMinutes(NOW, -1490),
    exitedAt: addMinutes(NOW, -1480),
    expectedReturnAt: addMinutes(NOW, -1300),
    returnedAt: addMinutes(NOW, -1310), // 10 min early
  });
  db.requests = [r1, r2, r3, r4, r5, r6, rYesterday];
  db.events = [
    makeEvent("e1", r2, "EXIT_VERIFIED", addMinutes(NOW, -60)),
    makeEvent("e2", r3, "EXIT_VERIFIED", addMinutes(NOW, -170)),
    makeEvent("e3", r3, "OVERDUE_FLAGGED", addMinutes(NOW, -28)),
    makeEvent("e4", r4, "EXIT_VERIFIED", addMinutes(NOW, -210)),
    makeEvent("e5", r5, "EXIT_VERIFIED", addMinutes(NOW, -580)),
    makeEvent("e6", r5, "RETURN_VERIFIED", addMinutes(NOW, -400)),
    makeEvent("e7", rYesterday, "EXIT_VERIFIED", addMinutes(NOW, -1480)),
    makeEvent("e8", rYesterday, "RETURN_VERIFIED", addMinutes(NOW, -1310)),
  ];
  db.notifications = [];
  db.corrections = [];
  return db;
}

describe("time helpers (AN-01, AN-02)", () => {
  it("AN-01 IST↔UTC conversion round-trips including the date boundary", () => {
    const utc = zonedDateTimeToUtc("2026-12-28", "00:30", TZ);
    expect(utc?.toISOString()).toBe("2026-12-27T19:00:00.000Z");
    expect(dateKeyInTz("2026-12-27T19:00:00.000Z", TZ)).toBe("2026-12-28");
    expect(timeKeyInTz("2026-12-27T19:00:00.000Z", TZ)).toBe("00:30");
    const parts = zonedParts(utc!, TZ);
    expect(parts).toMatchObject({ year: 2026, month: 12, day: 28, hour: 0, minute: 30 });
    expect(zonedDateTimeToUtc("2026-12-28", "23:59", TZ)?.toISOString()).toBe("2026-12-28T18:29:00.000Z");
    expect(zonedDateTimeToUtc("2026-02-31", "10:00", TZ)).toBeNull();
    expect(zonedDateTimeToUtc("not-a-date", "10:00", TZ)).toBeNull();
    // invalid wall-clock string
    expect(zonedDateTimeToUtc("2026-12-28", "25:00", TZ)).toBeNull();
  });

  it("AN-02 'today' boundaries use the institution timezone", () => {
    // 2026-12-28T19:00Z is 2026-12-29 00:30 IST
    const start = startOfZonedDayUtc("2026-12-28T19:00:00.000Z", TZ);
    expect(start.toISOString()).toBe("2026-12-28T18:30:00.000Z");
    expect(isTodayInTz("2026-12-28T18:29:59.000Z", "2026-12-28T19:00:00.000Z", TZ)).toBe(false);
    expect(isTodayInTz("2026-12-28T18:30:00.000Z", "2026-12-28T19:00:00.000Z", TZ)).toBe(true);
    // and the same instant is still 28 Dec in UTC
    expect(dateKeyInTz("2026-12-28T19:00:00.000Z", "UTC")).toBe("2026-12-28");
    expect(minutesBetween("2026-12-28T10:00:00.000Z", "2026-12-28T11:15:00.000Z")).toBe(75);
    expect(minutesLate("2026-12-28T09:00:00.000Z", NOW)).toBe(60);
    expect(minutesLate("2026-12-28T11:00:00.000Z", NOW)).toBe(0);
    expect(formatDuration(130)).toBe("2 h 10 min");
    expect(formatDuration(45)).toBe("45 min");
    expect(formatSmartDateTime("2026-12-28T12:00:00.000Z", NOW, TZ, "en")).toMatch(/^Today/);
    expect(formatSmartDateTime("2026-12-29T12:00:00.000Z", NOW, TZ, "en")).toMatch(/^Tomorrow/);
  });
});

describe("analytics (AN-03..AN-06)", () => {
  it("AN-03 KPI counts: inside = active students − distinct outside students", () => {
    const db = fixtureDb();
    const stats = computeOverview(db, NOW);
    const activeStudents = db.students.filter((s) => s.status === "active").length;
    expect(stats.totalStudents).toBe(activeStudents);
    expect(stats.outside).toBe(3); // r2 EXIT_VERIFIED, r3 OVERDUE, r4 RETURN_PENDING
    expect(stats.inside).toBe(activeStudents - 3);
    expect(stats.pending).toBe(1);
    expect(stats.overdue).toBe(1);
    expect(stats.returnPending).toBe(1);
    expect(stats.totalHostels).toBe(4);
    // scoping to one hostel
    const kaveri = computeOverview(db, NOW, { hostelIds: ["h-kaveri"] });
    expect(kaveri.outside).toBe(2); // r3, r4
    expect(kaveri.pending).toBe(1);
    expect(kaveri.overdue).toBe(1);
    expect(kaveri.totalHostels).toBe(1);
  });

  it("AN-04 pending/overdue/today's departures & returns come from events + timezone", () => {
    const db = fixtureDb();
    const stats = computeOverview(db, NOW);
    expect(stats.overdue).toBe(1);
    expect(stats.todayRequests).toBe(6); // r1..r6 submitted within today IST
    expect(stats.todayDepartures).toBe(4); // e1, e2, e4, e5 today (e7 yesterday)
    expect(stats.todayReturns).toBe(1); // e6 today (e8 yesterday)
    const summaries = getHostelSummaries(db, NOW);
    expect(summaries).toHaveLength(4);
    const kvr = summaries.find((s) => s.hostelId === "h-kaveri")!;
    expect(kvr.outside).toBe(2);
    expect(kvr.overdue).toBe(1);
    expect(kvr.pending).toBe(1);
    expect(kvr.todayDepartures).toBe(3); // r3, r4, r5
    expect(kvr.todayReturns).toBe(1); // r5 return event
    expect(kvr.todayReturns + kvr.todayDepartures).toBeGreaterThan(0);
  });

  it("AN-05 hostel comparison covers active hostels with occupancy metrics", () => {
    const db = fixtureDb();
    const rows = getHostelSummaries(db, NOW);
    expect(rows.map((r) => r.hostelId).sort()).toEqual(["h-godavari", "h-kaveri", "h-krishna", "h-narmada"]);
    for (const row of rows) {
      expect(row.occupancyPct).toBeGreaterThanOrEqual(0);
      expect(row.occupancyPct).toBeLessThanOrEqual(100);
      expect(row.capacity).toBeGreaterThan(0);
      expect(row.occupancyPct).toBe(Math.min(100, Math.round((row.students / row.capacity) * 100)));
    }
    const depts = getDepartmentComparison(db, NOW, 30);
    expect(depts.length).toBeGreaterThan(0);
    for (const d of depts) expect(d.students).toBeGreaterThan(0);
  });

  it("AN-06 reason distribution, approval metrics and late-return summary are exact on the fixture", () => {
    const db = fixtureDb();
    const from = new Date(NOW.getTime() - 24 * 3600 * 1000);
    const to = new Date(NOW.getTime() + 3600 * 1000);
    const reasons = getReasonDistribution(db, from, to);
    // r1..r6 submitted within the last 24 h (r7 was 25 h ago)
    expect(reasons.reduce((s, r) => s + r.count, 0)).toBe(6);
    expect(reasons.find((r) => r.category === "personal")?.count).toBe(2);

    const approval = getApprovalMetrics(db, from, to);
    // decided in range: r2 (approve), r3 (approve), r4 (approve), r5 (approve), r6 (reject)
    expect(approval.approved).toBe(4);
    expect(approval.rejected).toBe(1);
    expect(approval.decided).toBe(5);
    expect(approval.approvalRatePct).toBe(80);
    expect(approval.avgApprovalMinutes).toBe(16); // (20+20+20+10+10)/5
    expect(approval.pending).toBe(1);

    const late = getLateReturnSummary(db, from, to);
    expect(late.returned).toBe(2); // r5 today (late 30 min) + r7 yesterday (10 min early)
    expect(late.onTime).toBe(1);
    expect(late.late).toBe(1);
    expect(late.lateRatePct).toBe(50);
    expect(late.avgLateMinutes).toBe(30);
  });

  it("trend, occupancy trend and alerts compute without crashing and stay factual", () => {
    const db = fixtureDb();
    const series = getTrendSeries(db, NOW, 14);
    expect(series).toHaveLength(14);
    expect(series.at(-1)?.requests).toBeGreaterThan(0);
    expect(series.at(-1)?.departures).toBe(4);
    expect(series.at(-1)?.returns).toBe(1);
    const occ = getOccupancyTrend(db, NOW, 7);
    expect(occ).toHaveLength(7);
    for (const p of occ) expect(p.occupancyPct).toBeGreaterThanOrEqual(0);
    const alerts = computeAlerts(db, NOW);
    expect(alerts.some((a) => a.kind === "overdue")).toBe(true);
    expect(alerts.some((a) => a.tone === "danger" && /overdue/i.test(a.title))).toBe(true);
    expect(alerts.some((a) => /risk|suspect|accus/i.test(`${a.title} ${a.detail}`))).toBe(false);
    const order = { danger: 0, warning: 1, info: 2 } as const;
    const ranks = alerts.map((a) => order[a.tone]);
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  });
});

describe("reports & CSV (AN-07, AN-08)", () => {
  it("AN-07 report builder daily/weekly/monthly totals are consistent with rows", () => {
    const db = fixtureDb();
    for (const period of ["daily", "weekly", "monthly"] as const) {
      const report = buildReport(db, period, NOW);
      expect(report.period).toBe(period);
      expect(report.rows.length).toBeGreaterThan(0);
      expect(report.rangeLabel.length).toBeGreaterThan(0);
      expect(report.insights.length).toBeGreaterThan(0);
      for (const key of ["students", "requests", "approved", "rejected", "departures", "returns", "overdueFlags"] as const) {
        expect(report.totals[key]).toBe(report.rows.reduce((s, r) => s + r[key], 0));
      }
      expect(report.totals.requests).toBeGreaterThanOrEqual(report.totals.approved + report.totals.rejected);
    }
    const daily = buildReport(db, "daily", NOW);
    expect(daily.totals.departures).toBe(4);
    expect(daily.totals.returns).toBe(1);
    expect(daily.totals.requests).toBe(6);
    const monthly = buildReport(db, "monthly", NOW, ["h-kaveri"]);
    expect(monthly.rows.map((r) => r.hostelId)).toEqual(["h-kaveri"]);
    const range = reportRange("weekly", NOW, TZ);
    expect(range.to.getTime()).toBeGreaterThan(range.from.getTime());
    expect(reportRange("monthly", NOW, TZ).from.getTime()).toBeLessThan(reportRange("weekly", NOW, TZ).from.getTime());
    expect(reportRange("daily", NOW, TZ).from.getTime()).toBeLessThanOrEqual(NOW.getTime());
  });

  it("AN-08 CSV export escapes commas, quotes and newlines and keeps a header row", () => {
    const rows = [
      { name: "Plain", note: "simple" },
      { name: "Comma, Name", note: 'He said "hello"' },
      { name: "Line\nBreak", note: "a,b" },
    ];
    const csv = toCsv(
      [
        { key: "name", label: "Name" },
        { key: "note", label: "Note" },
      ],
      rows,
    );
    const lines = csv.split("\r\n");
    expect(lines[0]).toBe("Name,Note");
    expect(csv.endsWith("\r\n")).toBe(true);
    expect(csv).toContain('"Comma, Name","He said ""hello"""');
    expect(csv).toContain('"Line\nBreak","a,b"');
    expect(parseCsvLine('"a,b","say ""hi""",plain')).toEqual(["a,b", 'say "hi"', "plain"]);
  });
});
