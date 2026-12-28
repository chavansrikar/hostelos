import { describe, expect, it } from "vitest";
import { DomainError } from "@/lib/domain/errors";
import {
  evaluateReturnLocation,
  geofenceConfigOf,
  haversineMeters,
} from "@/lib/domain/geofence";
import type { DemoDb } from "@/lib/domain/types";
import { applyCommand, withOverdueSweep, type Command } from "../commands";
import { generateDemoDb } from "../seed";

const NOW = new Date("2026-12-28T10:00:00.000Z");

function fresh(): DemoDb {
  return structuredClone(generateDemoDb(NOW));
}

function expectCode(fn: () => unknown, code: string) {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(DomainError);
    expect((error as DomainError).code).toBe(code);
    return error as DomainError;
  }
  throw new Error(`Expected DomainError ${code} but nothing was thrown`);
}

function run(db: DemoDb, profileId: string | null, command: Command, now: Date = NOW): DemoDb {
  return applyCommand(db, profileId, command, now);
}

function req(db: DemoDb, id: string) {
  const r = db.requests.find((x) => x.id === id);
  if (!r) throw new Error(`missing request ${id}`);
  return r;
}

const KVR = { latitude: 16.3067, longitude: 80.4365, geofenceRadiusM: 250, accuracyThresholdM: 150, freshnessThresholdS: 300, manualVerificationPolicy: "allow_with_reason" as const };

function fix(now: Date = NOW, overrides: Partial<{ latitude: number; longitude: number; accuracyM: number; capturedAt: string }> = {}) {
  return { latitude: 16.3074, longitude: 80.4365, accuracyM: 20, capturedAt: now.toISOString(), ...overrides };
}

describe("geofence domain (GEO-01..GEO-05)", () => {
  it("GEO-01 Haversine distance is zero for identical points and ~111 km per degree latitude", () => {
    expect(haversineMeters(16.3067, 80.4365, 16.3067, 80.4365)).toBe(0);
    const oneDegree = haversineMeters(16, 80, 17, 80);
    expect(oneDegree).toBeGreaterThan(111_000);
    expect(oneDegree).toBeLessThan(111_400);
    // Symmetry
    expect(haversineMeters(16.3067, 80.4365, 16.3074, 80.4365)).toBeCloseTo(
      haversineMeters(16.3074, 80.4365, 16.3067, 80.4365),
      6,
    );
    // ~78 m north for 0.0007 degrees latitude
    const north = haversineMeters(16.3067, 80.4365, 16.3074, 80.4365);
    expect(north).toBeGreaterThan(70);
    expect(north).toBeLessThan(85);
  });

  it("GEO-02 geofenceConfigOf returns null unless lat/lng are valid numbers", () => {
    expect(geofenceConfigOf(null)).toBeNull();
    expect(geofenceConfigOf({ latitude: null, longitude: null })).toBeNull();
    expect(geofenceConfigOf({ latitude: 91, longitude: 80 })).toBeNull();
    expect(geofenceConfigOf({ latitude: 16, longitude: 180.1 })).toBeNull();
    const cfg = geofenceConfigOf(KVR);
    expect(cfg?.radiusM).toBe(250);
    expect(cfg?.manualVerificationPolicy).toBe("allow_with_reason");
  });

  it("GEO-03 eligibility: inside, outside, low accuracy, stale, future and invalid coordinates", () => {
    expect(evaluateReturnLocation(KVR, fix(), NOW)).toMatchObject({ eligible: true, reason: "eligible" });
    const outside = evaluateReturnLocation(KVR, fix(NOW, { latitude: 16.32 }), NOW);
    expect(outside.eligible).toBe(false);
    expect(outside.reason).toBe("outside_geofence");
    expect(outside.distanceM).toBeGreaterThan(250);
    expect(evaluateReturnLocation(KVR, fix(NOW, { accuracyM: 400 }), NOW).reason).toBe("low_accuracy");
    const stale = evaluateReturnLocation(KVR, fix(new Date(NOW.getTime() - 301_000)), NOW);
    expect(stale.reason).toBe("stale_location");
    expect(evaluateReturnLocation(KVR, fix(NOW, { capturedAt: new Date(NOW.getTime() + 600_000).toISOString() }), NOW).reason).toBe("invalid_location");
    expect(evaluateReturnLocation(KVR, fix(NOW, { latitude: 120 }), NOW).reason).toBe("invalid_location");
    expect(evaluateReturnLocation(KVR, null, NOW).reason).toBe("location_missing");
    expect(evaluateReturnLocation({ latitude: null, longitude: null }, null, NOW)).toMatchObject({
      eligible: true,
      reason: "not_configured",
    });
  });

  it("GEO-04 confirmReturn rejects missing/outside/low-accuracy/stale/invalid location without mutating state", () => {
    const db0 = fresh();
    const outside = db0.requests.find((r) => r.studentId === "stu-010" && r.state === "EXIT_VERIFIED")!;
    const base = { type: "movement.confirmReturn" as const, requestId: outside.id, expectedVersion: outside.version };
    expectCode(() => run(db0, "p-stu-010", base), "GEOFENCE_REQUIRED");
    expectCode(() => run(db0, "p-stu-010", { ...base, location: fix(NOW, { latitude: 16.4 }) }), "OUTSIDE_GEOFENCE");
    expectCode(() => run(db0, "p-stu-010", { ...base, location: fix(NOW, { accuracyM: 500 }) }), "LOW_ACCURACY");
    expectCode(
      () => run(db0, "p-stu-010", { ...base, location: fix(new Date(NOW.getTime() - 3600_000)) }),
      "STALE_LOCATION",
    );
    expectCode(() => run(db0, "p-stu-010", { ...base, location: fix(NOW, { latitude: 95 }) }), "INVALID_LOCATION");
    expectCode(() => run(db0, "p-stu-010", { ...base, location: { ...fix(), capturedAt: "not-a-date" } }), "INVALID_LOCATION");
    expect(req(db0, outside.id).state).toBe("EXIT_VERIFIED");

    // Another student cannot confirm this student's return even with a valid fix.
    expectCode(() => run(db0, "p-stu-011", { ...base, location: fix() }), "FORBIDDEN");
  });

  it("GEO-05 confirmReturn with a valid fix records evidence, rejects duplicates, and verifyReturn uses it", () => {
    const db0 = fresh();
    const outside = db0.requests.find((r) => r.studentId === "stu-010" && r.state === "EXIT_VERIFIED")!;
    const db1 = run(db0, "p-stu-010", {
      type: "movement.confirmReturn",
      requestId: outside.id,
      expectedVersion: outside.version,
      location: fix(),
    });
    const r1 = req(db1, outside.id);
    expect(r1.state).toBe("RETURN_PENDING");
    expect(r1.returnEvidence?.method).toBe("geofence");
    expect(r1.returnEvidence?.location).toMatchObject({ eligible: true, reason: "eligible" });
    expect(r1.returnEvidence?.location?.distanceM).toBeGreaterThan(50);
    expect(r1.returnEvidence?.location?.distanceM).toBeLessThan(100);
    const ev = db1.events.find((e) => e.requestId === r1.id && e.type === "RETURN_CONFIRMED")!;
    expect((ev.metadata.geofence as Record<string, unknown>).eligible).toBe(true);
    expect(db1.auditLogs.at(-1)?.action).toBe("request.confirm_return");

    // Duplicate return confirmation is rejected (already RETURN_PENDING).
    expectCode(
      () =>
        run(db1, "p-stu-010", {
          type: "movement.confirmReturn",
          requestId: r1.id,
          expectedVersion: r1.version,
          location: fix(),
        }),
      "INVALID_TRANSITION",
    );

    // Warden in another hostel cannot verify; owner cannot verify; student cannot self-verify.
    expectCode(
      () => run(db1, "p-warden-2", { type: "movement.verifyReturn", requestId: r1.id, expectedVersion: r1.version }),
      "FORBIDDEN",
    );
    expectCode(
      () => run(db1, "p-owner", { type: "movement.verifyReturn", requestId: r1.id, expectedVersion: r1.version }),
      "FORBIDDEN",
    );
    expectCode(
      () => run(db1, "p-stu-010", { type: "movement.verifyReturn", requestId: r1.id, expectedVersion: r1.version }),
      "FORBIDDEN",
    );

    const db2 = run(db1, "p-warden-1", {
      type: "movement.verifyReturn",
      requestId: r1.id,
      expectedVersion: r1.version,
    });
    const r2 = req(db2, r1.id);
    expect(r2.state).toBe("RETURNED");
    expect(r2.returnEvidence?.method).toBe("geofence");
    expect(r2.returnEvidence?.verifiedBy).toBe("p-warden-1");
    const verified = db2.events.find((e) => e.requestId === r1.id && e.type === "RETURN_VERIFIED")!;
    expect(verified.metadata.verificationMethod).toBe("geofence");
    expect(verified.metadata.manualOverride).toBe(false);
  });
});

describe("manual verification + geofence policy (GEO-06..GEO-08)", () => {
  it("GEO-06 manual override from EXIT_VERIFIED requires reason >= 5 chars and is audited", () => {
    const db0 = fresh();
    const outside = db0.requests.find((r) => r.studentId === "stu-011" && r.state === "EXIT_VERIFIED")!;
    const base = { type: "movement.verifyReturn" as const, requestId: outside.id, expectedVersion: outside.version };
    expectCode(() => run(db0, "p-warden-1", base), "REASON_REQUIRED");
    expectCode(
      () => run(db0, "p-warden-1", { ...base, method: "manual_override", reason: "ok" }),
      "REASON_REQUIRED",
    );
    const db1 = run(db0, "p-warden-1", {
      ...base,
      method: "manual_override",
      reason: "Verified student at the gate register during app outage",
      note: "Gate register page 12",
    });
    const r = req(db1, outside.id);
    expect(r.state).toBe("RETURNED");
    expect(r.returnEvidence?.method).toBe("manual_override");
    expect(r.returnEvidence?.verificationNote).toContain("gate register");
    const ev = db1.events.find((e) => e.requestId === outside.id && e.type === "RETURN_VERIFIED")!;
    expect(ev.metadata.manualOverride).toBe(true);
    expect(ev.metadata.manualReason).toContain("gate register");
    expect(db1.auditLogs.at(-1)?.action).toBe("movement.verify_return");
    expect(db1.auditLogs.at(-1)?.metadata.manualOverride).toBe(true);
  });

  it("GEO-07 gps_only policy blocks manual override even with a reason, and blocks geofence verify without student confirmation", () => {
    const db0 = fresh();
    const kaveri = db0.hostels.find((h) => h.id === "h-kaveri")!;
    kaveri.manualVerificationPolicy = "gps_only";
    const outside = db0.requests.find((r) => r.studentId === "stu-011" && r.state === "EXIT_VERIFIED")!;
    expectCode(
      () =>
        run(db0, "p-warden-1", {
          type: "movement.verifyReturn",
          requestId: outside.id,
          expectedVersion: outside.version,
          method: "manual_override",
          reason: "Trying to override without GPS",
        }),
      "MANUAL_VERIFICATION_BLOCKED",
    );
    expectCode(
      () =>
        run(db0, "p-warden-1", {
          type: "movement.verifyReturn",
          requestId: outside.id,
          expectedVersion: outside.version,
          method: "geofence",
        }),
      "GEOFENCE_REQUIRED",
    );
    // The student can still confirm with a valid fix, then the warden verifies by geofence.
    const db1 = run(db0, "p-stu-011", {
      type: "movement.confirmReturn",
      requestId: outside.id,
      expectedVersion: outside.version,
      location: fix(),
    });
    const r1 = req(db1, outside.id);
    const db2 = run(db1, "p-warden-1", {
      type: "movement.verifyReturn",
      requestId: r1.id,
      expectedVersion: r1.version,
    });
    expect(req(db2, r1.id).state).toBe("RETURNED");
  });

  it("GEO-08 hostels without a geofence keep the legacy flow (no GPS needed)", () => {
    const db0 = fresh();
    const kaveri = db0.hostels.find((h) => h.id === "h-kaveri")!;
    kaveri.latitude = null;
    kaveri.longitude = null;
    const outside = db0.requests.find((r) => r.studentId === "stu-010" && r.state === "EXIT_VERIFIED")!;
    const db1 = run(db0, "p-stu-010", {
      type: "movement.confirmReturn",
      requestId: outside.id,
      expectedVersion: outside.version,
    });
    const r1 = req(db1, outside.id);
    expect(r1.state).toBe("RETURN_PENDING");
    expect(r1.returnEvidence?.method).toBe("legacy");
    expect(r1.returnEvidence?.location).toBeNull();
    const db2 = run(db1, "p-warden-1", {
      type: "movement.verifyReturn",
      requestId: r1.id,
      expectedVersion: r1.version,
    });
    const r2 = req(db2, r1.id);
    expect(r2.state).toBe("RETURNED");
    expect(r2.returnEvidence?.method).toBe("legacy");
  });

  it("GEO-09 owner geofence configuration validates and is audited; non-owner is forbidden", () => {
    const db0 = fresh();
    expectCode(
      () => run(db0, "p-warden-1", { type: "admin.updateHostel", hostelId: "h-kaveri", patch: { geofenceRadiusM: 120 } }),
      "FORBIDDEN",
    );
    expectCode(
      () => run(db0, "p-owner", { type: "admin.updateHostel", hostelId: "h-kaveri", patch: { latitude: 16.31 } }),
      "VALIDATION",
    );
    expectCode(
      () => run(db0, "p-owner", { type: "admin.updateHostel", hostelId: "h-kaveri", patch: { geofenceRadiusM: 5 } }),
      "VALIDATION",
    );
    expectCode(
      () => run(db0, "p-owner", { type: "admin.updateHostel", hostelId: "h-kaveri", patch: { accuracyThresholdM: 1 } }),
      "VALIDATION",
    );
    const db1 = run(db0, "p-owner", {
      type: "admin.updateHostel",
      hostelId: "h-kaveri",
      patch: { geofenceRadiusM: 180, accuracyThresholdM: 80, freshnessThresholdS: 120, manualVerificationPolicy: "gps_only" },
    });
    const h = db1.hostels.find((x) => x.id === "h-kaveri")!;
    expect(h.geofenceRadiusM).toBe(180);
    expect(h.accuracyThresholdM).toBe(80);
    expect(h.freshnessThresholdS).toBe(120);
    expect(h.manualVerificationPolicy).toBe("gps_only");
    expect(db1.auditLogs.some((a) => a.action === "hostel.geofence_update")).toBe(true);
    // Clearing both coordinates disables the geofence.
    const db2 = run(db1, "p-owner", {
      type: "admin.updateHostel",
      hostelId: "h-kaveri",
      patch: { latitude: null, longitude: null },
    });
    expect(geofenceConfigOf(db2.hostels.find((x) => x.id === "h-kaveri")!)).toBeNull();
  });
});

describe("emergency workflow (EMG-01..EMG-06)", () => {
  it("EMG-01 student reports an emergency even with an active exit request; wardens and owner are notified", () => {
    const db0 = fresh();
    // stu-004 has a PENDING request; stu-001 has no active request. Use stu-004 (Kaveri).
    const db1 = run(db0, "p-stu-004", {
      type: "emergency.report",
      emergencyType: "medical",
      note: "Feeling unwell near the gate",
    });
    const ev = db1.emergencyEvents.at(-1)!;
    expect(ev.studentId).toBe("stu-004");
    expect(ev.hostelId).toBe("h-kaveri");
    expect(ev.type).toBe("medical");
    expect(ev.status).toBe("open");
    expect(ev.acknowledgedAt).toBeNull();
    expect(ev.resolvedAt).toBeNull();
    expect(db1.notifications.some((n) => n.type === "emergency" && n.recipientProfileId === "p-warden-1")).toBe(true);
    expect(db1.notifications.some((n) => n.type === "emergency" && n.recipientProfileId === "p-owner")).toBe(true);
    expect(db1.notifications.some((n) => n.type === "emergency" && n.recipientProfileId === "p-stu-004")).toBe(true);
    const audit = db1.auditLogs.at(-1)!;
    expect(audit.action).toBe("emergency.report");
    expect(audit.entityType).toBe("emergency");
    // Existing exit request state is untouched.
    expect(db1.requests.find((r) => r.studentId === "stu-004" && r.state === "PENDING")).toBeTruthy();
  });

  it("EMG-02 duplicate open emergency is rejected; only students can report", () => {
    const db0 = fresh();
    const db1 = run(db0, "p-stu-004", { type: "emergency.report", emergencyType: "safety", note: "Unsafe lighting" });
    expectCode(() => run(db1, "p-stu-004", { type: "emergency.report", emergencyType: "safety" }), "DUPLICATE_ACTIVE_REQUEST");
    expectCode(() => run(db0, "p-warden-1", { type: "emergency.report" }), "FORBIDDEN");
    expectCode(() => run(db0, "p-owner", { type: "emergency.report" }), "FORBIDDEN");
    // seeded open emergency for stu-058 blocks a second one
    expectCode(() => run(db0, "p-stu-058", { type: "emergency.report", emergencyType: "contact_warden" }), "DUPLICATE_ACTIVE_REQUEST");
  });

  it("EMG-03 acknowledge: assigned warden only, once; student is notified; other warden/hostel isolated", () => {
    const db0 = fresh();
    const db1 = run(db0, "p-stu-004", { type: "emergency.report", emergencyType: "family", note: "Urgent call from home" });
    const id = db1.emergencyEvents.at(-1)!.id;
    expectCode(() => run(db1, "p-warden-2", { type: "emergency.acknowledge", emergencyId: id }), "FORBIDDEN");
    expectCode(() => run(db1, "p-stu-004", { type: "emergency.acknowledge", emergencyId: id }), "FORBIDDEN");
    expectCode(() => run(db1, "p-owner", { type: "emergency.acknowledge", emergencyId: id }), "FORBIDDEN");
    const db2 = run(db1, "p-warden-1", { type: "emergency.acknowledge", emergencyId: id });
    const ev = db2.emergencyEvents.find((e) => e.id === id)!;
    expect(ev.status).toBe("acknowledged");
    expect(ev.acknowledgedBy).toBe("p-warden-1");
    expect(ev.acknowledgedAt).toBe(NOW.toISOString());
    expect(db2.notifications.some((n) => n.type === "emergency_acknowledged" && n.recipientProfileId === "p-stu-004")).toBe(true);
    expect(db2.auditLogs.at(-1)?.action).toBe("emergency.acknowledge");
    expectCode(() => run(db2, "p-warden-1", { type: "emergency.acknowledge", emergencyId: id }), "INVALID_TRANSITION");
  });

  it("EMG-04 resolve: assigned warden or owner can resolve with note; student is notified; repeat rejected", () => {
    const db0 = fresh();
    const db1 = run(db0, "p-stu-004", { type: "emergency.report", emergencyType: "medical", note: "Need help" });
    const id = db1.emergencyEvents.at(-1)!.id;
    const db2 = run(db1, "p-warden-1", { type: "emergency.acknowledge", emergencyId: id });
    expectCode(() => run(db2, "p-warden-2", { type: "emergency.resolve", emergencyId: id, note: "nope" }), "FORBIDDEN");
    expectCode(() => run(db2, "p-stu-004", { type: "emergency.resolve", emergencyId: id }), "FORBIDDEN");
    const db3 = run(db2, "p-warden-1", { type: "emergency.resolve", emergencyId: id, note: "Warden visited the room; student is fine." });
    const ev = db3.emergencyEvents.find((e) => e.id === id)!;
    expect(ev.status).toBe("resolved");
    expect(ev.resolvedBy).toBe("p-warden-1");
    expect(ev.resolutionNote).toContain("student is fine");
    expect(db3.notifications.some((n) => n.type === "emergency_resolved" && n.recipientProfileId === "p-stu-004")).toBe(true);
    expect(db3.notifications.some((n) => n.type === "emergency_resolved" && n.recipientProfileId === "p-owner")).toBe(true);
    expectCode(() => run(db3, "p-warden-1", { type: "emergency.resolve", emergencyId: id }), "INVALID_TRANSITION");

    // Owner can resolve an acknowledged emergency too.
    const db4 = run(db0, "p-stu-005", { type: "emergency.report", emergencyType: "safety", note: "Unsafe corridor" });
    const id2 = db4.emergencyEvents.at(-1)!.id;
    const db5 = run(db4, "p-owner", { type: "emergency.resolve", emergencyId: id2, note: "Security notified." });
    expect(db5.emergencyEvents.find((e) => e.id === id2)?.status).toBe("resolved");
  });

  it("EMG-05 escalation sweep notifies owner + wardens once for unacknowledged emergencies past the policy window", () => {
    const db0 = fresh();
    const db1 = run(db0, "p-stu-004", { type: "emergency.report", emergencyType: "safety", note: "Need urgent help" });
    const id = db1.emergencyEvents.at(-1)!.id;
    // Before the window: no escalation.
    const early = new Date(NOW.getTime() + 5 * 60000);
    const db2 = run(db1, "p-owner", { type: "system.sweepOverdue" }, early);
    expect(db2.emergencyEvents.find((e) => e.id === id)?.escalatedAt).toBeNull();
    expect(db2.notifications.some((n) => n.type === "emergency_escalated" && n.recipientProfileId === "p-owner")).toBe(false);
    // After the 10-minute default window: escalated exactly once. (The seeded
    // open emergency for stu-058, created 4 min before NOW, also crosses the
    // 10-minute threshold at +11 min, so scope assertions to db3 vs db2 deltas.)
    const ownerEscalationsBefore = db2.notifications.filter(
      (n) => n.type === "emergency_escalated" && n.recipientProfileId === "p-owner",
    ).length;
    const later = new Date(NOW.getTime() + 11 * 60000);
    const db3 = withOverdueSweep(db2, later);
    const ev = db3.emergencyEvents.find((e) => e.id === id)!;
    expect(ev.escalatedAt).toBe(later.toISOString());
    const ownerEscalationsAfter = db3.notifications.filter(
      (n) => n.type === "emergency_escalated" && n.recipientProfileId === "p-owner",
    );
    expect(ownerEscalationsAfter.length - ownerEscalationsBefore).toBeGreaterThanOrEqual(1);
    const studentName = db1.profiles.find((p) => p.id === "p-stu-004")!.fullName;
    const escalationForStudent = ownerEscalationsAfter
      .slice(ownerEscalationsBefore)
      .find((n) => n.title.includes(studentName));
    expect(escalationForStudent).toBeTruthy();
    expect(db3.notifications.some((n) => n.type === "emergency_escalated" && n.recipientProfileId === "p-warden-1")).toBe(true);
    expect(db3.auditLogs.some((a) => a.action === "emergency.escalate" && a.entityId === id)).toBe(true);
    // Idempotent on the next sweep.
    const db4 = withOverdueSweep(db3, new Date(later.getTime() + 60000));
    expect(db4.emergencyEvents.find((e) => e.id === id)?.escalatedAt).toBe(ev.escalatedAt);
    expect(
      db4.notifications.filter((n) => n.type === "emergency_escalated" && n.recipientProfileId === "p-owner").length,
    ).toBe(ownerEscalationsAfter.length);
    // Acknowledged emergencies never escalate.
    const dbAck = run(db1, "p-warden-1", { type: "emergency.acknowledge", emergencyId: id });
    const dbAck2 = withOverdueSweep(dbAck, new Date(NOW.getTime() + 60 * 60000));
    expect(dbAck2.emergencyEvents.find((e) => e.id === id)?.escalatedAt).toBeNull();
  });

  it("EMG-06 return reminder sweep sends one reminder inside the configured lead window", () => {
    const db0 = fresh();
    const inside = db0.requests.find((r) => r.state === "EXIT_VERIFIED")!;
    // Choose a time just before expected return by 10 min (default lead = 30 min).
    const justBefore = new Date(new Date(inside.expectedReturnAt).getTime() - 10 * 60000);
    const db1 = withOverdueSweep(db0, justBefore);
    const reminders = db1.notifications.filter((n) => n.type === "return_reminder" && n.requestId === inside.id);
    expect(reminders.length).toBe(1);
    expect(reminders[0]!.recipientProfileId).toBe(`p-${inside.studentId}`);
    // Running again does not repeat the reminder.
    const db2 = withOverdueSweep(db1, new Date(justBefore.getTime() + 60000));
    expect(db2.notifications.filter((n) => n.type === "return_reminder" && n.requestId === inside.id).length).toBe(1);
  });

  it("EMG-07 settings for escalation/reminder validate and persist", () => {
    const db0 = fresh();
    expectCode(
      () => run(db0, "p-owner", { type: "admin.updateSettings", patch: { emergencyEscalationMinutes: 0 } }),
      "VALIDATION",
    );
    expectCode(
      () => run(db0, "p-owner", { type: "admin.updateSettings", patch: { returnReminderLeadMinutes: 999 } }),
      "VALIDATION",
    );
    expectCode(
      () => run(db0, "p-warden-1", { type: "admin.updateSettings", patch: { emergencyEscalationMinutes: 5 } }),
      "FORBIDDEN",
    );
    const db1 = run(db0, "p-owner", {
      type: "admin.updateSettings",
      patch: { emergencyEscalationMinutes: 5, returnReminderLeadMinutes: 15 },
    });
    expect(db1.settings.emergencyEscalationMinutes).toBe(5);
    expect(db1.settings.returnReminderLeadMinutes).toBe(15);
  });

  it("EMG-08 warden floor/block responsibilities validate against assigned hostels and persist", () => {
    const db0 = fresh();
    expectCode(
      () =>
        run(db0, "p-owner", {
          type: "admin.updateWarden",
          wardenId: "w-1",
          patch: { responsibilities: [{ hostelId: "h-godavari", floors: ["Block A"] }] },
        }),
      "VALIDATION",
    );
    const db1 = run(db0, "p-owner", {
      type: "admin.updateWarden",
      wardenId: "w-1",
      patch: {
        responsibilities: [{ hostelId: "h-kaveri", floors: ["Block A", "Floor 2"] }],
      },
    });
    const w = db1.wardens.find((x) => x.id === "w-1")!;
    expect(w.responsibilities).toEqual([{ hostelId: "h-kaveri", floors: ["Block A", "Floor 2"] }]);
    expect(db1.auditLogs.at(-1)?.action).toBe("warden.update");
  });
});
