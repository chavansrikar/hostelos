import { describe, expect, it } from "vitest";
import type { DemoDb, ExitRequest } from "@/lib/domain/types";
import { generateDemoDb } from "@/lib/data/seed";
import {
  ACADEMIC_DAY_END_HOUR,
  ACADEMIC_DAY_START_HOUR,
  activePrintJobs,
  availableMenu,
  buildWatchtowerDigest,
  computeProductivePatterns,
  localDateParts,
  pendingCanteenOrders,
  productiveMinutesBetween,
  zonedTimeToUtc,
} from "../patterns";

const TZ = "Asia/Kolkata";

/** UTC ISO for an IST wall-clock time (Dec 2026). */
function ist(month: number, day: number, hour: number, minute = 0): string {
  return new Date(zonedTimeToUtc(2026, month, day, hour, minute, TZ)).toISOString();
}

function trip(overrides: Partial<ExitRequest>): ExitRequest {
  const base = generateDemoDb(new Date("2026-01-01T00:00:00.000Z")).requests[0];
  return {
    ...base,
    id: overrides.id ?? "r-test",
    state: "RETURNED",
    reasonCategory: "academic",
    ...overrides,
  };
}

const NOW = new Date("2026-12-28T10:00:00.000Z");

function dbWith(requests: ExitRequest[]): DemoDb {
  const db = structuredClone(generateDemoDb(NOW));
  db.requests = requests;
  db.emergencyEvents = [];
  db.complaints = [];
  db.maintenance = [];
  db.institution.timezone = TZ;
  return db;
}

describe("productive minutes (PAT-01)", () => {
  it("counts full trip minutes inside 08:00–18:00 local", () => {
    expect(productiveMinutesBetween(ist(12, 20, 9), ist(12, 20, 11), TZ)).toBe(120);
    // 07:00–10:00 → clipped to 08:00–10:00
    expect(productiveMinutesBetween(ist(12, 20, 7), ist(12, 20, 10), TZ)).toBe(120);
    // 17:00–20:00 → clipped to 17:00–18:00
    expect(productiveMinutesBetween(ist(12, 20, 17), ist(12, 20, 20), TZ)).toBe(60);
    // entirely outside academic hours
    expect(productiveMinutesBetween(ist(12, 20, 19), ist(12, 20, 21), TZ)).toBe(0);
    expect(productiveMinutesBetween(ist(12, 20, 5), ist(12, 20, 7, 30), TZ)).toBe(0);
    // boundaries
    expect(productiveMinutesBetween(ist(12, 20, 8), ist(12, 20, 18), TZ)).toBe(600);
  });

  it("clips multi-day trips per local calendar day", () => {
    // Day 1 17:00 → day 2 09:00 = 60 (17–18) + 60 (08–09) = 120
    expect(productiveMinutesBetween(ist(12, 20, 17), ist(12, 21, 9), TZ)).toBe(120);
    // Day 1 10:00 → day 3 11:00 = 480 (day 1) + 600 (day 2) + 180 (day 3) = 1260
    expect(productiveMinutesBetween(ist(12, 20, 10), ist(12, 22, 11), TZ)).toBe(1260);
  });

  it("handles missing or inverted intervals and timezone offsets", () => {
    expect(productiveMinutesBetween(null, ist(12, 20, 11), TZ)).toBe(0);
    expect(productiveMinutesBetween(ist(12, 20, 9), null, TZ)).toBe(0);
    expect(productiveMinutesBetween(ist(12, 20, 11), ist(12, 20, 9), TZ)).toBe(0);
    // Same interval evaluated in UTC: 09:00–11:00 UTC is fully inside 08:00–18:00 UTC.
    expect(
      productiveMinutesBetween("2026-12-20T09:00:00.000Z", "2026-12-20T11:00:00.000Z", "UTC"),
    ).toBe(120);
    // 09:00–11:00 IST is 03:30–05:30 UTC → outside UTC academic hours.
    expect(productiveMinutesBetween(ist(12, 20, 9), ist(12, 20, 11), "UTC")).toBe(0);
  });

  it("derives local date parts in the requested timezone", () => {
    const p = localDateParts(new Date(ist(12, 21, 0, 15)), TZ);
    expect(p).toMatchObject({ year: 2026, month: 12, day: 21, hour: 0, minute: 15, weekday: 1 });
    const utc = localDateParts(new Date("2026-12-20T18:45:00.000Z"), "UTC");
    expect(utc).toMatchObject({ year: 2026, month: 12, day: 20, hour: 18, minute: 45, weekday: 0 });
  });
});

describe("productive-time patterns (PAT-02)", () => {
  const requests: ExitRequest[] = [
    // Current window — Sunday 09:00–11:00 IST, expected 10:30 → late, academic, 120 productive
    trip({
      id: "r-1",
      exitedAt: ist(12, 20, 9),
      returnedAt: ist(12, 20, 11),
      expectedReturnAt: ist(12, 20, 10, 30),
      reasonCategory: "academic",
      hostelId: "h-kaveri",
    }),
    // Monday 07:00–10:00 IST, expected 11:00 → on time, academic, 120 productive
    trip({
      id: "r-2",
      exitedAt: ist(12, 21, 7),
      returnedAt: ist(12, 21, 10),
      expectedReturnAt: ist(12, 21, 11),
      reasonCategory: "academic",
      hostelId: "h-godavari",
    }),
    // Tuesday 17:00–20:00 IST, expected 21:00 → on time, medical, 60 productive
    trip({
      id: "r-3",
      exitedAt: ist(12, 22, 17),
      returnedAt: ist(12, 22, 20),
      expectedReturnAt: ist(12, 22, 21),
      reasonCategory: "medical",
      hostelId: "h-kaveri",
    }),
    // Previous equal window — Nov 20 09:00–11:00 IST, 120 productive
    trip({
      id: "r-old",
      exitedAt: ist(11, 20, 9),
      returnedAt: ist(11, 20, 11),
      expectedReturnAt: ist(11, 20, 11),
      reasonCategory: "academic",
      hostelId: "h-kaveri",
    }),
    // Still out — not a completed trip
    trip({
      id: "r-open",
      state: "EXIT_VERIFIED",
      exitedAt: ist(12, 27, 9),
      returnedAt: null,
      hostelId: "h-kaveri",
    }),
  ];

  it("aggregates only completed trips in the window and compares to the prior window", () => {
    const p = computeProductivePatterns(dbWith(requests), { days: 30, now: NOW });
    expect(p.rangeDays).toBe(30);
    expect(p.completedTrips).toBe(3);
    expect(p.totalTripMinutes).toBe(120 + 180 + 180);
    expect(p.productiveMinutes).toBe(120 + 120 + 60);
    expect(p.productiveSharePct).toBe(63);
    expect(p.averageTripMinutes).toBe(160);
    expect(p.averageProductiveMinutes).toBe(100);
    expect(p.previousProductiveMinutes).toBe(120);
    expect(p.trendPct).toBe(150);
    expect(p.lateReturns).toBe(1);
    expect(p.lateReturnRatePct).toBe(33);
  });

  it("builds hourly, weekday, reason and peak-window distributions", () => {
    const p = computeProductivePatterns(dbWith(requests), { days: 30, now: NOW });
    expect(p.hourly).toHaveLength(24);
    expect(p.hourly[9].departures).toBe(1);
    expect(p.hourly[7].departures).toBe(1);
    expect(p.hourly[17].departures).toBe(1);
    expect(p.hourly[11].returns).toBe(1);
    expect(p.hourly[10].returns).toBe(1);
    expect(p.hourly[20].returns).toBe(1);
    // Dec 20 2026 = Sunday (0), Dec 21 = Monday (1), Dec 22 = Tuesday (2)
    expect(p.weekdays.map((w) => w.trips)).toEqual([1, 1, 1, 0, 0, 0, 0]);
    expect(p.weekdays[0].productiveMinutes).toBe(120);
    expect(p.weekdays[2].productiveMinutes).toBe(60);
    expect(p.peakWindow).toEqual({ startHour: 8, endHour: 10, departures: 1 });
    expect(p.peakWindow!.startHour).toBeGreaterThanOrEqual(ACADEMIC_DAY_START_HOUR);
    expect(p.peakWindow!.endHour).toBeLessThanOrEqual(ACADEMIC_DAY_END_HOUR);
    expect(p.topReasons.map((r) => [r.category, r.trips, r.sharePct])).toEqual([
      ["academic", 2, 67],
      ["medical", 1, 33],
    ]);
  });

  it("emits localizable factual insight keys with parameters", () => {
    const p = computeProductivePatterns(dbWith(requests), { days: 30, now: NOW });
    const byKey = Object.fromEntries(p.insights.map((i) => [i.key, i.params]));
    expect(byKey["patterns.insight.productiveShare"]).toEqual({ percent: 63 });
    expect(byKey["patterns.insight.peakWindow"]).toEqual({ start: "08:00", end: "10:00", trips: 1 });
    expect(byKey["patterns.insight.topReason"]).toEqual({ reasonKey: "reason.academic", trips: 2 });
    expect(byKey["patterns.insight.peakWeekday"]).toEqual({ weekdayKey: "patterns.weekday.0", trips: 1 });
    expect(byKey["patterns.insight.lateReturns"]).toEqual({ percent: 33, count: 1 });
    expect(byKey["patterns.insight.trendUp"]).toEqual({ percent: 150 });
    // never names or ranks students
    const serialized = JSON.stringify(p);
    for (const profile of generateDemoDb(NOW).profiles.filter((x) => x.role === "student")) {
      expect(serialized).not.toContain(profile.fullName);
      expect(serialized).not.toContain(profile.email);
    }
  });

  it("filters by hostel when requested", () => {
    const kaveri = computeProductivePatterns(dbWith(requests), { days: 30, now: NOW, hostelId: "h-kaveri" });
    expect(kaveri.completedTrips).toBe(2);
    expect(kaveri.productiveMinutes).toBe(180);
    const godavari = computeProductivePatterns(dbWith(requests), { days: 30, now: NOW, hostelId: "h-godavari" });
    expect(godavari.completedTrips).toBe(1);
    expect(godavari.productiveMinutes).toBe(120);
  });

  it("reports no-data and no-baseline states honestly", () => {
    const empty = computeProductivePatterns(dbWith([]), { days: 30, now: NOW });
    expect(empty.completedTrips).toBe(0);
    expect(empty.productiveSharePct).toBe(0);
    expect(empty.trendPct).toBeNull();
    expect(empty.peakWindow).toBeNull();
    expect(empty.insights).toEqual([{ key: "patterns.insight.noData", params: {} }]);

    const noBaseline = computeProductivePatterns(dbWith([requests[0]]), { days: 30, now: NOW });
    expect(noBaseline.trendPct).toBeNull();
    expect(noBaseline.insights.some((i) => i.key.startsWith("patterns.insight.trend"))).toBe(false);
    expect(noBaseline.insights.some((i) => i.key === "patterns.insight.noData")).toBe(false);
  });

  it("reports down / steady trends and clamps the window", () => {
    const current = trip({
      id: "r-now",
      exitedAt: ist(12, 27, 9),
      returnedAt: ist(12, 27, 9, 30),
      expectedReturnAt: ist(12, 27, 10),
    });
    const prior = trip({
      id: "r-prior",
      exitedAt: ist(12, 5, 9),
      returnedAt: ist(12, 5, 11),
      expectedReturnAt: ist(12, 5, 11),
    });
    const down = computeProductivePatterns(dbWith([current, prior]), { days: 20, now: NOW });
    expect(down.productiveMinutes).toBe(30);
    expect(down.previousProductiveMinutes).toBe(120);
    expect(down.trendPct).toBe(-75);
    expect(down.insights.find((i) => i.key === "patterns.insight.trendDown")?.params).toEqual({ percent: 75 });

    const steady = computeProductivePatterns(
      dbWith([
        trip({ id: "s1", exitedAt: ist(12, 27, 9), returnedAt: ist(12, 27, 10), expectedReturnAt: ist(12, 27, 10) }),
        trip({ id: "s2", exitedAt: ist(12, 5, 9), returnedAt: ist(12, 5, 10), expectedReturnAt: ist(12, 5, 10) }),
      ]),
      { days: 20, now: NOW },
    );
    expect(steady.trendPct).toBe(0);
    expect(steady.insights.find((i) => i.key === "patterns.insight.steady")?.params).toEqual({ percent: 0 });

    expect(computeProductivePatterns(dbWith([]), { now: NOW, days: 0 }).rangeDays).toBe(1);
    expect(computeProductivePatterns(dbWith([]), { now: NOW, days: 9999 }).rangeDays).toBe(180);
  });
});

describe("watchtower digest (PAT-03)", () => {
  it("returns active hostels sorted critical → attention → steady with factual alerts", () => {
    const db = structuredClone(generateDemoDb(NOW));
    const digest = buildWatchtowerDigest(db, NOW);
    expect(digest.generatedAt).toBe(NOW.toISOString());
    expect(digest.hostels.length).toBe(db.hostels.filter((h) => h.status === "active").length);
    const rank = { critical: 0, attention: 1, steady: 2 } as const;
    for (let i = 1; i < digest.hostels.length; i += 1) {
      expect(rank[digest.hostels[i - 1].level]).toBeLessThanOrEqual(rank[digest.hostels[i].level]);
    }
    for (const h of digest.hostels) {
      for (const alert of h.alerts) {
        expect(alert.key.startsWith("watchtower.alert.")).toBe(true);
      }
      if (h.openEmergencies > 0) {
        expect(h.level).toBe("critical");
        expect(h.alerts).toContainEqual({ key: "watchtower.alert.emergency", level: "critical", count: h.openEmergencies });
      }
      if (h.overdueReturns > 0) {
        expect(h.level).toBe("critical");
        expect(h.alerts.some((a) => a.key === "watchtower.alert.overdue")).toBe(true);
      }
      if (h.activeWardens === 0) expect(h.alerts.some((a) => a.key === "watchtower.alert.noWardens")).toBe(true);
      if (h.activeStaff === 0) expect(h.alerts.some((a) => a.key === "watchtower.alert.noStaff")).toBe(true);
      expect(h.occupancyPct).toBe(Math.round((h.occupancy / h.capacity) * 100));
    }
    const totals = digest.totals;
    expect(totals.hostels).toBe(digest.hostels.length);
    expect(totals.critical + totals.attention + totals.steady).toBe(totals.hostels);
    expect(totals.openEmergencies).toBe(digest.hostels.reduce((s, h) => s + h.openEmergencies, 0));
    expect(totals.activeStaff).toBe(digest.hostels.reduce((s, h) => s + h.activeStaff, 0));
    // never contains individual student names
    const json = JSON.stringify(digest);
    for (const profile of db.profiles.filter((x) => x.role === "student")) {
      expect(json).not.toContain(profile.fullName);
      expect(json).not.toContain(profile.email);
    }
  });

  it("marks a fully staffed, quiet hostel as steady and flags missing wardens/staff", () => {
    const db = dbWith([]);
    // Make every hostel quiet: no active requests, emergencies, complaints or maintenance.
    for (const hostel of db.hostels) {
      db.staff.push({
        id: `staff-x-${hostel.id}`,
        hostelId: hostel.id,
        fullName: "Test Staff",
        role: "caretaker",
        employeeId: `S-X-${hostel.id}`,
        phone: "",
        status: "active",
        createdAt: NOW.toISOString(),
      });
    }
    const quiet = buildWatchtowerDigest(db, NOW);
    for (const h of quiet.hostels) {
      expect(h.alerts).toEqual([]);
      expect(h.level).toBe("steady");
    }
    expect(quiet.totals.steady).toBe(quiet.totals.hostels);

    // Remove a warden from Kaveri and all staff from Godavari.
    const modified = structuredClone(db);
    const kaveriWarden = modified.wardens.find((w) => w.hostelIds.includes("h-kaveri") && w.status === "active");
    if (kaveriWarden) kaveriWarden.hostelIds = kaveriWarden.hostelIds.filter((id) => id !== "h-kaveri");
    modified.staff = modified.staff.filter((s) => s.hostelId !== "h-godavari");
    const digest = buildWatchtowerDigest(modified, NOW);
    const kaveri = digest.hostels.find((h) => h.hostelId === "h-kaveri")!;
    const godavari = digest.hostels.find((h) => h.hostelId === "h-godavari")!;
    expect(kaveri.alerts.map((a) => a.key)).toContain("watchtower.alert.noWardens");
    expect(kaveri.level).toBe("attention");
    expect(godavari.alerts.map((a) => a.key)).toContain("watchtower.alert.noStaff");
    expect(godavari.activeStaff).toBe(0);
    // attention hostels sort before steady ones
    const levels = digest.hostels.map((h) => h.level);
    expect(levels.indexOf("attention")).toBeLessThan(levels.lastIndexOf("steady"));
  });

  it("counts only active hostels", () => {
    const db = structuredClone(generateDemoDb(NOW));
    db.hostels[0].status = "archived";
    const digest = buildWatchtowerDigest(db, NOW);
    expect(digest.hostels.some((h) => h.hostelId === db.hostels[0].id)).toBe(false);
    expect(digest.hostels).toHaveLength(db.hostels.length - 1);
  });
});

describe("module list helpers (PAT-04)", () => {
  it("filters and sorts active canteen orders, print jobs and available menu", () => {
    const db = generateDemoDb(NOW);
    const orders = pendingCanteenOrders(db.canteenOrders);
    expect(orders.every((o) => ["placed", "preparing", "ready"].includes(o.status))).toBe(true);
    expect(orders.map((o) => o.id)).toEqual(["ord-1", "ord-2", "ord-3"]);
    const jobs = activePrintJobs(db.printJobs);
    expect(jobs.every((j) => ["submitted", "printing", "ready"].includes(j.status))).toBe(true);
    expect(jobs.map((j) => j.id)).toEqual(["job-1", "job-2", "job-3"]);
    const menu = availableMenu(db.canteenMenu);
    expect(menu.every((m) => m.available)).toBe(true);
    expect(menu.some((m) => m.id === "menu-12")).toBe(false);
    expect(menu).toHaveLength(db.canteenMenu.length - 1);
    // sorted by category then name
    const sorted = [...menu].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
    expect(menu.map((m) => m.id)).toEqual(sorted.map((m) => m.id));
  });
});
