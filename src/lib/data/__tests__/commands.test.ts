import { describe, expect, it } from "vitest";
import { DomainError } from "@/lib/domain/errors";
import type { DemoDb, ExitRequest } from "@/lib/domain/types";
import { isActiveState } from "@/lib/domain/workflow";
import { applyCommand, type Command } from "../commands";
import { generateDemoDb } from "../seed";
import { DEMO_DB_KEY, DEMO_SESSION_KEY, DemoStore } from "../store";

const NOW = new Date("2026-12-28T10:00:00.000Z");
const PLUS = (min: number) => new Date(NOW.getTime() + min * 60000).toISOString();

function fresh(): DemoDb {
  return structuredClone(generateDemoDb(NOW));
}

/** Default test location: inside the Kaveri hostel geofence (seed coords). */
function kvrFix(now: Date = NOW, overrides: Partial<{ latitude: number; longitude: number; accuracyM: number; capturedAt: string }> = {}) {
  return {
    latitude: 16.3067,
    longitude: 80.4365,
    accuracyM: 20,
    capturedAt: now.toISOString(),
    ...overrides,
  };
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

function req(db: DemoDb, id: string): ExitRequest {
  const r = db.requests.find((x) => x.id === id);
  if (!r) throw new Error(`missing request ${id}`);
  return r;
}

function pendingOf(db: DemoDb, studentId: string): ExitRequest {
  const r = db.requests.find((x) => x.studentId === studentId && x.state === "PENDING");
  if (!r) throw new Error(`no pending request for ${studentId}`);
  return r;
}

const validInput = {
  destination: "State Central Library, Afzalgunj",
  reasonCategory: "academic",
  reasonText: "Need reference books for the mini project.",
  expectedReturnAt: PLUS(180),
  notes: "Back before dinner",
  hasPhotoEvidence: false,
  isEmergency: false,
};

describe("seed invariants (CM-01)", () => {
  it("CM-01 seed has consistent active requests, events, notifications and audit references", () => {
    const db = fresh();
    const activeByStudent = new Map<string, number>();
    for (const r of db.requests) {
      if (isActiveState(r.state)) activeByStudent.set(r.studentId, (activeByStudent.get(r.studentId) ?? 0) + 1);
    }
    for (const [, count] of activeByStudent) expect(count).toBeLessThanOrEqual(1);
    const studentIds = new Set(db.students.map((s) => s.id));
    const profileIds = new Set(db.profiles.map((p) => p.id));
    const requestIds = new Set(db.requests.map((r) => r.id));
    for (const r of db.requests) {
      expect(studentIds.has(r.studentId)).toBe(true);
      if (r.exitedAt) {
        expect(db.events.some((e) => e.requestId === r.id && e.type === "EXIT_VERIFIED")).toBe(true);
      }
      if (r.returnedAt) {
        expect(db.events.some((e) => e.requestId === r.id && e.type === "RETURN_VERIFIED")).toBe(true);
      }
    }
    for (const e of db.events) {
      expect(requestIds.has(e.requestId)).toBe(true);
      if (e.actorProfileId) expect(profileIds.has(e.actorProfileId)).toBe(true);
    }
    for (const a of db.auditLogs) {
      if (a.actorProfileId) expect(profileIds.has(a.actorProfileId)).toBe(true);
      if (a.entityType === "exit_request") expect(requestIds.has(a.entityId)).toBe(true);
    }
    for (const n of db.notifications) expect(profileIds.has(n.recipientProfileId)).toBe(true);
    // Demo accounts with no active request are available for fresh journeys.
    for (const sid of ["stu-001", "stu-002"]) {
      expect(db.requests.some((r) => r.studentId === sid && isActiveState(r.state))).toBe(false);
    }
    // Warden-1 (Kaveri) sees a full worked set of states.
    const kaveriStates = new Set(db.requests.filter((r) => r.hostelId === "h-kaveri").map((r) => r.state));
    for (const state of ["PENDING", "NEEDS_CLARIFICATION", "APPROVED", "EXIT_VERIFIED", "OVERDUE", "RETURN_PENDING", "RETURNED", "REJECTED", "CANCELLED"]) {
      expect(kaveriStates.has(state as ExitRequest["state"]), `seed state ${state}`).toBe(true);
    }
  });
});

describe("request submission and decisions (CM-02..CM-09)", () => {
  it("CM-02 submit creates PENDING request, audit and notifications to hostel wardens only", () => {
    const db0 = fresh();
    const eventsBefore = db0.events.length;
    const db = run(db0, "p-stu-001", { type: "request.submit", input: validInput });
    const reqs = db.requests.filter((r) => r.studentId === "stu-001");
    expect(reqs).toHaveLength(1);
    const r = reqs[0];
    expect(r.state).toBe("PENDING");
    expect(r.hostelId).toBe("h-kaveri");
    expect(r.submittedAt).toBe(NOW.toISOString());
    expect(r.version).toBe(1);
    expect(db.events.length).toBe(eventsBefore);
    expect(db.auditLogs.at(-1)?.action).toBe("request.submit");
    expect(db.auditLogs.at(-1)?.entityId).toBe(r.id);
    const notifs = db.notifications.filter((n) => n.requestId === r.id);
    expect(notifs.map((n) => n.recipientProfileId)).toEqual(["p-warden-1"]);
    expect(notifs[0].type).toBe("request_submitted");
    // original object untouched (immutability)
    expect(db0.requests.some((x) => x.studentId === "stu-001")).toBe(false);
  });

  it("CM-03 submitting while an active request exists raises DUPLICATE_ACTIVE_REQUEST", () => {
    const db1 = run(fresh(), "p-stu-001", { type: "request.submit", input: validInput });
    expectCode(() => run(db1, "p-stu-001", { type: "request.submit", input: validInput }), "DUPLICATE_ACTIVE_REQUEST");
    // seeded student with active request
    expectCode(() => run(fresh(), "p-stu-004", { type: "request.submit", input: validInput }), "DUPLICATE_ACTIVE_REQUEST");
    // draft counts as active too
    // submitting an existing draft converts that draft instead of duplicating
    const drafted = run(fresh(), "p-stu-001", { type: "request.saveDraft", input: { destination: "Library", expectedReturnAt: PLUS(120) } });
    const submitted = run(drafted, "p-stu-001", { type: "request.submit", input: validInput });
    const mine = submitted.requests.filter((r) => r.studentId === "stu-001");
    expect(mine).toHaveLength(1);
    expect(mine[0].state).toBe("PENDING");
    expect(mine[0].destination).toBe(validInput.destination);
  });

  it("CM-04 invalid submissions raise VALIDATION", () => {
    expectCode(() => run(fresh(), "p-stu-001", { type: "request.submit", input: { ...validInput, expectedReturnAt: PLUS(-30) } }), "VALIDATION");
    expectCode(() => run(fresh(), "p-stu-001", { type: "request.submit", input: { ...validInput, destination: "   " } }), "VALIDATION");
    expectCode(() => run(fresh(), "p-stu-001", { type: "request.submit", input: { ...validInput, reasonText: "no" } }), "VALIDATION");
    expectCode(() => run(fresh(), "p-warden-1", { type: "request.submit", input: validInput }), "FORBIDDEN");
    expectCode(() => run(fresh(), "p-owner", { type: "request.submit", input: validInput }), "FORBIDDEN");
  });

  it("CM-05 approve sets APPROVED, bumps version, audits, notifies student, and creates no movement event", () => {
    const db0 = fresh();
    const r0 = pendingOf(db0, "stu-004");
    const eventsBefore = db0.events.length;
    const db = run(db0, "p-warden-1", { type: "request.approve", requestId: r0.id, expectedVersion: r0.version, note: "Approved, be back on time." });
    const r = req(db, r0.id);
    expect(r.state).toBe("APPROVED");
    expect(r.version).toBe(r0.version + 1);
    expect(r.decidedBy).toBe("p-warden-1");
    expect(r.decidedAt).toBe(NOW.toISOString());
    expect(r.exitedAt).toBeNull();
    expect(db.events.length).toBe(eventsBefore);
    expect(db.auditLogs.at(-1)?.action).toBe("request.approve");
    const n = db.notifications.find((x) => x.requestId === r.id && x.type === "request_approved");
    expect(n?.recipientProfileId).toBe("p-stu-004");
  });

  it("CM-06 stale version raises VERSION_CONFLICT and leaves state unchanged", () => {
    const db0 = fresh();
    const r0 = pendingOf(db0, "stu-004");
    expectCode(
      () => run(db0, "p-warden-1", { type: "request.approve", requestId: r0.id, expectedVersion: r0.version + 5 }),
      "VERSION_CONFLICT",
    );
    const db1 = run(db0, "p-warden-1", { type: "request.approve", requestId: r0.id, expectedVersion: r0.version });
    expect(req(db1, r0.id).state).toBe("APPROVED");
    expectCode(
      () => run(db1, "p-warden-1", { type: "request.reject", requestId: r0.id, expectedVersion: r0.version, note: "Too late" }),
      "VERSION_CONFLICT",
    );
  });

  it("CM-07 unassigned warden is FORBIDDEN", () => {
    const db = fresh();
    const r = pendingOf(db, "stu-004"); // Kaveri
    expectCode(() => run(db, "p-warden-2", { type: "request.approve", requestId: r.id, expectedVersion: r.version }), "FORBIDDEN");
    expectCode(() => run(db, "p-owner", { type: "request.approve", requestId: r.id, expectedVersion: r.version }), "FORBIDDEN");
    expectCode(() => run(db, "p-stu-004", { type: "request.approve", requestId: r.id, expectedVersion: r.version }), "FORBIDDEN");
  });

  it("CM-08 reject requires a note and notifies the student", () => {
    const db = fresh();
    const r = pendingOf(db, "stu-004");
    expectCode(() => run(db, "p-warden-1", { type: "request.reject", requestId: r.id, expectedVersion: r.version, note: "" }), "VALIDATION");
    expectCode(() => run(db, "p-warden-1", { type: "request.reject", requestId: r.id, expectedVersion: r.version, note: "  " }), "VALIDATION");
    const db1 = run(db, "p-warden-1", { type: "request.reject", requestId: r.id, expectedVersion: r.version, note: "Please share the appointment slip." });
    expect(req(db1, r.id).state).toBe("REJECTED");
    expect(req(db1, r.id).decisionNote).toContain("appointment slip");
    const n = db1.notifications.find((x) => x.requestId === r.id && x.type === "request_rejected");
    expect(n?.recipientProfileId).toBe("p-stu-004");
    expect(n?.body).toContain("appointment slip");
  });

  it("CM-09 clarify requires a note; resubmit updates fields and returns to PENDING", () => {
    const db0 = fresh();
    const r0 = pendingOf(db0, "stu-005");
    expectCode(() => run(db0, "p-warden-1", { type: "request.clarify", requestId: r0.id, expectedVersion: r0.version, note: "" }), "VALIDATION");
    const db1 = run(db0, "p-warden-1", { type: "request.clarify", requestId: r0.id, expectedVersion: r0.version, note: "Which market and with whom?" });
    let r = req(db1, r0.id);
    expect(r.state).toBe("NEEDS_CLARIFICATION");
    expect(r.clarificationNote).toContain("market");
    expect(r.clarificationRequestedAt).toBe(NOW.toISOString());
    // student cannot resubmit someone else's request
    expectCode(
      () => run(db1, "p-stu-001", { type: "request.resubmit", requestId: r0.id, expectedVersion: r.version, input: validInput }),
      "FORBIDDEN",
    );
    // approve is not allowed while clarification pending
    expectCode(
      () => run(db1, "p-warden-1", { type: "request.approve", requestId: r0.id, expectedVersion: r.version }),
      "INVALID_TRANSITION",
    );
    const input = { ...validInput, destination: "Uppal Market with father", notes: "Father is visiting" };
    const db2 = run(db1, "p-stu-005", { type: "request.resubmit", requestId: r0.id, expectedVersion: r.version, input });
    r = req(db2, r0.id);
    expect(r.state).toBe("PENDING");
    expect(r.destination).toBe("Uppal Market with father");
    expect(r.version).toBe(r0.version + 2);
    expect(db2.auditLogs.at(-1)?.action).toBe("request.resubmit");
    expect(db2.notifications.some((n) => n.type === "request_resubmitted" && n.recipientProfileId === "p-warden-1")).toBe(true);
  });
});

describe("cancel and movement verification (CM-10..CM-16)", () => {
  it("CM-10 cancel from PENDING/APPROVED works; cancel after exit is rejected", () => {
    let db = fresh();
    const p = pendingOf(db, "stu-004");
    db = run(db, "p-stu-004", { type: "request.cancel", requestId: p.id, expectedVersion: p.version, reason: "Plan changed" });
    expect(req(db, p.id).state).toBe("CANCELLED");
    expect(req(db, p.id).cancelReason).toBe("Plan changed");

    const approved = db.requests.find((r) => r.studentId === "stu-008" && r.state === "APPROVED")!;
    db = run(db, "p-stu-008", { type: "request.cancel", requestId: approved.id, expectedVersion: approved.version });
    expect(req(db, approved.id).state).toBe("CANCELLED");

    const outside = db.requests.find((r) => r.state === "EXIT_VERIFIED" && r.hostelId === "h-kaveri")!;
    expectCode(
      () => run(db, `p-${outside.studentId}`, { type: "request.cancel", requestId: outside.id, expectedVersion: outside.version }),
      "INVALID_TRANSITION",
    );
    // another student cannot cancel
    expectCode(
      () => run(db, "p-stu-001", { type: "request.cancel", requestId: approved.id, expectedVersion: approved.version }),
      "FORBIDDEN",
    );
  });

  it("CM-11 verify exit only from APPROVED and records the departure event", () => {
    const db0 = fresh();
    const approved = db0.requests.find((r) => r.studentId === "stu-008" && r.state === "APPROVED")!;
    const pending = pendingOf(db0, "stu-004");
    expectCode(() => run(db0, "p-warden-1", { type: "movement.verifyExit", requestId: pending.id, expectedVersion: pending.version }), "INVALID_TRANSITION");
    expectCode(() => run(db0, "p-warden-2", { type: "movement.verifyExit", requestId: approved.id, expectedVersion: approved.version }), "FORBIDDEN");
    const db = run(db0, "p-warden-1", { type: "movement.verifyExit", requestId: approved.id, expectedVersion: approved.version });
    const r = req(db, approved.id);
    expect(r.state).toBe("EXIT_VERIFIED");
    expect(r.exitedAt).toBe(NOW.toISOString());
    expect(r.exitedVerifiedBy).toBe("p-warden-1");
    const ev = db.events.find((e) => e.requestId === r.id && e.type === "EXIT_VERIFIED")!;
    expect(ev.actorProfileId).toBe("p-warden-1");
    expect(ev.actorRole).toBe("warden");
    expect(ev.occurredAt).toBe(NOW.toISOString());
    expect(db.auditLogs.at(-1)?.action).toBe("movement.verify_exit");
    expect(db.notifications.some((n) => n.type === "exit_verified" && n.recipientProfileId === "p-stu-008")).toBe(true);
    expect(db.notifications.some((n) => n.type === "exit_verified" && n.recipientProfileId === "p-owner")).toBe(true);
  });

  it("CM-12 confirm return moves to RETURN_PENDING (never RETURNED) and flags late returns", () => {
    const db0 = fresh();
    const outside = db0.requests.find((r) => r.studentId === "stu-010" && r.state === "EXIT_VERIFIED")!;
    const db = run(db0, "p-stu-010", { type: "movement.confirmReturn", requestId: outside.id, expectedVersion: outside.version, location: kvrFix() });
    const r = req(db, outside.id);
    expect(r.state).toBe("RETURN_PENDING");
    expect(r.returnConfirmedAt).toBe(NOW.toISOString());
    expect(r.returnedAt).toBeNull();
    const ev = db.events.find((e) => e.requestId === r.id && e.type === "RETURN_CONFIRMED")!;
    expect(ev.metadata.lateReturn).toBe(false);
    expect(db.notifications.some((n) => n.type === "return_confirmed" && n.recipientProfileId === "p-warden-1")).toBe(true);

    const overdue = db.requests.find((r) => r.studentId === "stu-012" && r.state === "OVERDUE")!;
    const db2 = run(db, "p-stu-012", { type: "movement.confirmReturn", requestId: overdue.id, expectedVersion: overdue.version, location: kvrFix() });
    const lateEv = db2.events.find((e) => e.requestId === overdue.id && e.type === "RETURN_CONFIRMED")!;
    expect(lateEv.metadata.lateReturn).toBe(true);
    expect(req(db2, overdue.id).state).toBe("RETURN_PENDING");

    const approved = db.requests.find((r) => r.studentId === "stu-009" && r.state === "APPROVED")!;
    expectCode(() => run(db, "p-stu-009", { type: "movement.confirmReturn", requestId: approved.id, expectedVersion: approved.version }), "INVALID_TRANSITION");
    expectCode(() => run(db, "p-warden-1", { type: "movement.confirmReturn", requestId: outside.id, expectedVersion: req(db, outside.id).version }), "FORBIDDEN");
    expectCode(() => run(db, "p-owner", { type: "movement.confirmReturn", requestId: outside.id, expectedVersion: req(db, outside.id).version }), "FORBIDDEN");
  });

  it("CM-13 verify return from RETURN_PENDING and directly from EXIT_VERIFIED records metadata", () => {
    const db0 = fresh();
    const rp = db0.requests.find((r) => r.hostelId === "h-godavari" && r.state === "RETURN_PENDING")!;
    const db = run(db0, "p-warden-2", { type: "movement.verifyReturn", requestId: rp.id, expectedVersion: rp.version });
    const r = req(db, rp.id);
    expect(r.state).toBe("RETURNED");
    expect(r.returnedAt).toBe(NOW.toISOString());
    expect(r.returnVerifiedBy).toBe("p-warden-2");
    expect(new Date(r.returnedAt!).getTime()).toBeGreaterThanOrEqual(new Date(r.exitedAt!).getTime());
    const ev = db.events.find((e) => e.requestId === r.id && e.type === "RETURN_VERIFIED")!;
    expect(typeof ev.metadata.earlyReturn).toBe("boolean");
    expect(typeof ev.metadata.lateReturn).toBe("boolean");
    expect(ev.actorProfileId).toBe("p-warden-2");
    expect(db.notifications.some((n) => n.type === "return_verified" && n.recipientProfileId === `p-${rp.studentId}`)).toBe(true);

    const outside = db0.requests.find((r) => r.studentId === "stu-011" && r.state === "EXIT_VERIFIED")!;
    expectCode(() => run(db0, "p-warden-1", { type: "movement.verifyReturn", requestId: outside.id, expectedVersion: outside.version }), "REASON_REQUIRED");
    const db2 = run(db0, "p-warden-1", {
      type: "movement.verifyReturn",
      requestId: outside.id,
      expectedVersion: outside.version,
      method: "manual_override",
      reason: "Student was verified at the gate register after app issue",
    });
    expect(req(db2, outside.id).state).toBe("RETURNED");
    expect(req(db2, outside.id).returnEvidence?.method).toBe("manual_override");
  });

  it("CM-14 double verify return with stale version raises VERSION_CONFLICT and creates one event only", () => {
    const db0 = fresh();
    const rp = db0.requests.find((r) => r.hostelId === "h-kaveri" && r.state === "RETURN_PENDING")!;
    const db1 = run(db0, "p-warden-1", { type: "movement.verifyReturn", requestId: rp.id, expectedVersion: rp.version });
    const eventsAfterFirst = db1.events.filter((e) => e.requestId === rp.id && e.type === "RETURN_VERIFIED").length;
    expect(eventsAfterFirst).toBe(1);
    expectCode(
      () => run(db1, "p-warden-1", { type: "movement.verifyReturn", requestId: rp.id, expectedVersion: rp.version }),
      "VERSION_CONFLICT",
    );
    expect(db1.events.filter((e) => e.requestId === rp.id && e.type === "RETURN_VERIFIED")).toHaveLength(1);
  });

  it("CM-15 sweep overdue flips only eligible EXIT_VERIFIED requests and is idempotent", () => {
    const db0 = fresh();
    const later = new Date(NOW.getTime() + 400 * 60000);
    const eligible = db0.requests.filter((r) => r.state === "EXIT_VERIFIED" && new Date(r.expectedReturnAt) < later);
    const notEligible = db0.requests.filter((r) => r.state === "EXIT_VERIFIED" && new Date(r.expectedReturnAt) >= later);
    expect(eligible.length).toBeGreaterThan(0);
    const db1 = run(db0, "p-owner", { type: "system.sweepOverdue" }, later);
    for (const r of eligible) {
      const after = req(db1, r.id);
      expect(after.state).toBe("OVERDUE");
      expect(after.overdueFlaggedAt).toBe(later.toISOString());
      const ev = db1.events.find((e) => e.requestId === r.id && e.type === "OVERDUE_FLAGGED")!;
      expect(ev.actorProfileId).toBeNull();
      expect(ev.actorRole).toBe("system");
      expect(db1.notifications.some((n) => n.requestId === r.id && n.type === "overdue_alert" && n.recipientProfileId === "p-owner")).toBe(true);
    }
    for (const r of notEligible) expect(req(db1, r.id).state).toBe("EXIT_VERIFIED");
    const eventsAfter = db1.events.length;
    const db2 = run(db1, "p-owner", { type: "system.sweepOverdue" }, later);
    expect(db2.events.length).toBe(eventsAfter);
    expect(db2.requests.map((r) => `${r.id}:${r.version}`)).toEqual(db1.requests.map((r) => `${r.id}:${r.version}`));
  });

  it("CM-16 overdue → confirm → verify keeps overdueFlaggedAt and marks lateReturn", () => {
    const db0 = fresh();
    const overdue = db0.requests.find((r) => r.studentId === "stu-012" && r.state === "OVERDUE")!;
    const db1 = run(db0, "p-stu-012", { type: "movement.confirmReturn", requestId: overdue.id, expectedVersion: overdue.version, location: kvrFix() });
    const r1 = req(db1, overdue.id);
    const db2 = run(db1, "p-warden-1", { type: "movement.verifyReturn", requestId: overdue.id, expectedVersion: r1.version });
    const r2 = req(db2, overdue.id);
    expect(r2.state).toBe("RETURNED");
    expect(r2.overdueFlaggedAt).not.toBeNull();
    const ev = db2.events.find((e) => e.requestId === overdue.id && e.type === "RETURN_VERIFIED")!;
    expect(ev.metadata.lateReturn).toBe(true);
  });
});

describe("corrections, admin and notifications (CM-17..CM-24)", () => {
  it("CM-17 corrections use an allow-listed overlay, preserve originals and are audited", () => {
    const db0 = fresh();
    const returned = db0.requests.find((r) => r.hostelId === "h-kaveri" && r.state === "RETURNED")!;
    const studentProfile = `p-${returned.studentId}`;
    // unknown keys rejected
    expectCode(
      () =>
        run(db0, "p-warden-1", {
          type: "correction.request",
          requestId: returned.id,
          reason: "Trying to edit state directly",
          proposedChanges: { state: "APPROVED" } as never,
        }),
      "VALIDATION",
    );
    // out-of-scope warden rejected
    expectCode(
      () =>
        run(db0, "p-warden-2", {
          type: "correction.request",
          requestId: returned.id,
          reason: "Not my hostel record to change",
          proposedChanges: { destination: "Elsewhere" },
        }),
      "FORBIDDEN",
    );
    const db1 = run(db0, "p-warden-1", {
      type: "correction.request",
      requestId: returned.id,
      reason: "The gate register shows a different destination.",
      proposedChanges: { destination: "Government General Hospital (corrected)" },
    });
    const corr = db1.corrections.at(-1)!;
    expect(corr.status).toBe("pending");
    expect(corr.requestedBy).toBe("p-warden-1");
    expect(db1.auditLogs.at(-1)?.action).toBe("correction.request");
    // non-admin cannot review
    expectCode(() => run(db1, "p-warden-1", { type: "correction.review", correctionId: corr.id, approve: true, note: "ok" }), "FORBIDDEN");
    expectCode(() => run(db1, studentProfile, { type: "correction.review", correctionId: corr.id, approve: true }), "FORBIDDEN");
    const db2 = run(db1, "p-owner", { type: "correction.review", correctionId: corr.id, approve: true, note: "Checked gate register." });
    const c2 = db2.corrections.find((c) => c.id === corr.id)!;
    expect(c2.status).toBe("approved");
    expect(c2.reviewedBy).toBe("p-owner");
    const r2 = req(db2, returned.id);
    expect(r2.correctedFields.destination).toBe("Government General Hospital (corrected)");
    expect(r2.destination).toBe(returned.destination); // original preserved
    expect(r2.state).toBe("RETURNED");
    expect(db2.auditLogs.at(-1)?.action).toBe("correction.approve");
    // events unchanged by correction approval
    expect(db2.events.length).toBe(db0.events.length);
    // rejecting a correction leaves the overlay alone
    const db3 = run(db0, "p-warden-1", {
      type: "correction.request",
      requestId: returned.id,
      reason: "Please correct the expected return time by an hour.",
      proposedChanges: { expectedReturnAt: PLUS(20) },
    });
    const secondCorr = db3.corrections.at(-1)!;
    const db4 = run(db3, "p-owner", { type: "correction.review", correctionId: secondCorr.id, approve: false, note: "No" });
    expect(db4.corrections.find((c) => c.id === secondCorr.id)?.status).toBe("rejected");
    expect(req(db4, returned.id).correctedFields.expectedReturnAt).toBeUndefined();
    expect(db4.auditLogs.at(-1)?.action).toBe("correction.reject");
  });

  it("CM-18 admin hostel/warden lifecycle with audit; deactivated warden loses command access", () => {
    let db = fresh();
    const eventsBefore = db.events.length;
    expectCode(
      () => run(db, "p-warden-1", { type: "admin.createHostel", input: { name: "New Block", code: "NEW", type: "boys", capacity: 60, campusId: "campus-main", address: "North" } }),
      "FORBIDDEN",
    );
    db = run(db, "p-owner", { type: "admin.createHostel", input: { name: "New Block", code: "NEW", type: "boys", capacity: 60, campusId: "campus-main", address: "North" } });
    const hostel = db.hostels.find((h) => h.code === "NEW")!;
    expect(db.auditLogs.at(-1)?.action).toBe("hostel.create");
    expectCode(
      () => run(db, "p-owner", { type: "admin.createHostel", input: { name: "Duplicate", code: "new", type: "boys", capacity: 60, campusId: "campus-main", address: "" } }),
      "VALIDATION",
    );
    db = run(db, "p-owner", { type: "admin.updateHostel", hostelId: hostel.id, patch: { name: "New Block Renamed", capacity: 90 } });
    expect(db.hostels.find((h) => h.id === hostel.id)?.capacity).toBe(90);
    const studentsBefore = db.students.length;
    db = run(db, "p-owner", { type: "admin.archiveHostel", hostelId: hostel.id, archived: true });
    expect(db.hostels.find((h) => h.id === hostel.id)?.status).toBe("archived");
    expect(db.students.length).toBe(studentsBefore);
    expect(db.events.length).toBe(eventsBefore);

    db = run(db, "p-owner", { type: "admin.createWarden", input: { fullName: "Test Warden", email: "test.warden@hostelos.demo", employeeId: "W-9001", hostelIds: ["h-kaveri"] } });
    const warden = db.wardens.find((w) => w.employeeId === "W-9001")!;
    expect(warden.profileId).toBeTruthy();
    expect(db.profiles.find((p) => p.id === warden.profileId)?.role).toBe("warden");
    db = run(db, "p-owner", { type: "admin.setWardenHostels", wardenId: warden.id, hostelIds: ["h-godavari"] });
    expect(db.wardens.find((w) => w.id === warden.id)?.hostelIds).toEqual(["h-godavari"]);
    // newly created warden can decide a Godavari request
    const gReq = pendingOf(db, "stu-083"); // Godavari (stu-055..083)
    const dbApprove = run(db, warden.profileId, { type: "request.approve", requestId: gReq.id, expectedVersion: gReq.version });
    expect(req(dbApprove, gReq.id).state).toBe("APPROVED");
    // deactivate → forbidden
    db = run(db, "p-owner", { type: "admin.updateWarden", wardenId: warden.id, patch: { status: "inactive" } });
    expect(db.profiles.find((p) => p.id === warden.profileId)?.status).toBe("inactive");
    const gReq2 = db.requests.find((r) => r.hostelId === "h-godavari" && r.state === "PENDING")!;
    expectCode(() => run(db, warden.profileId, { type: "request.approve", requestId: gReq2.id, expectedVersion: gReq2.version }), "FORBIDDEN");
  });

  it("CM-19 room assignment validates hostel match and audits changes", () => {
    const db0 = fresh();
    const kaveriRoom = db0.rooms.find((r) => r.hostelId === "h-kaveri" && r.id !== db0.students.find((s) => s.id === "stu-001")?.roomId)!;
    expectCode(() => run(db0, "p-owner", { type: "admin.assignRoom", studentId: "stu-002", roomId: kaveriRoom.id }), "VALIDATION");
    expectCode(() => run(db0, "p-warden-1", { type: "admin.assignRoom", studentId: "stu-001", roomId: kaveriRoom.id }), "FORBIDDEN");
    const db1 = run(db0, "p-owner", { type: "admin.assignRoom", studentId: "stu-001", roomId: kaveriRoom.id });
    expect(db1.students.find((s) => s.id === "stu-001")?.roomId).toBe(kaveriRoom.id);
    expect(db1.auditLogs.at(-1)?.action).toBe("student.assign_room");
    const db2 = run(db1, "p-owner", { type: "admin.assignRoom", studentId: "stu-001", roomId: null });
    expect(db2.students.find((s) => s.id === "stu-001")?.roomId).toBeNull();
  });

  it("CM-20 settings update is audited and owner-only", () => {
    const db0 = fresh();
    expectCode(() => run(db0, "p-warden-1", { type: "admin.updateSettings", patch: { graceMinutes: 30 } }), "FORBIDDEN");
    const db1 = run(db0, "p-owner", { type: "admin.updateSettings", patch: { graceMinutes: 30, approvalSlaMinutes: 45, notificationRules: { ...db0.settings.notificationRules, dailyDigest: false } } });
    expect(db1.settings.graceMinutes).toBe(30);
    expect(db1.settings.approvalSlaMinutes).toBe(45);
    expect(db1.settings.notificationRules.dailyDigest).toBe(false);
    expect(db1.settings.notificationRules.overdueAlerts).toBe(true);
    expect(db1.auditLogs.at(-1)?.action).toBe("settings.update");
    expectCode(() => run(db1, "p-owner", { type: "admin.updateSettings", patch: { graceMinutes: -1 } }), "VALIDATION");
  });

  it("CM-21 append-only logs: event/audit ids and payloads persist across many commands", () => {
    const db0 = fresh();
    const originalEvents = JSON.stringify(db0.events);
    const originalAudits = JSON.stringify(db0.auditLogs);
    let db = db0;
    const p = pendingOf(db, "stu-004");
    db = run(db, "p-warden-1", { type: "request.approve", requestId: p.id, expectedVersion: p.version });
    db = run(db, "p-warden-1", { type: "movement.verifyExit", requestId: p.id, expectedVersion: req(db, p.id).version }, new Date(NOW.getTime() + 60000));
    const t120 = new Date(NOW.getTime() + 120000);
    db = run(db, "p-stu-004", { type: "movement.confirmReturn", requestId: p.id, expectedVersion: req(db, p.id).version, location: kvrFix(t120) }, t120);
    db = run(db, "p-warden-1", { type: "movement.verifyReturn", requestId: p.id, expectedVersion: req(db, p.id).version }, new Date(NOW.getTime() + 180000));
    db = run(db, "p-owner", { type: "admin.updateSettings", patch: { graceMinutes: 25 } });
    expect(db.events.length).toBeGreaterThan(db0.events.length);
    expect(db.auditLogs.length).toBeGreaterThan(db0.auditLogs.length);
    // Every original entry is still present, byte-for-byte, at the prefix.
    expect(JSON.stringify(db.events.slice(0, db0.events.length))).toBe(originalEvents);
    expect(JSON.stringify(db.auditLogs.slice(0, db0.auditLogs.length))).toBe(originalAudits);
    expect(new Set(db.events.map((e) => e.id)).size).toBe(db.events.length);
    expect(new Set(db.auditLogs.map((a) => a.id)).size).toBe(db.auditLogs.length);
  });

  it("CM-22 sign-in / sign-out / session and inactive accounts (store)", () => {
    const mem = new Map<string, string>();
    const fakeWindow = {
      localStorage: {
        getItem: (k: string) => mem.get(k) ?? null,
        setItem: (k: string, v: string) => void mem.set(k, v),
        removeItem: (k: string) => void mem.delete(k),
      },
    };
    const prev = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = fakeWindow;
    try {
      const store = new DemoStore();
      store.hydrate();
      const s0 = store.getSnapshot();
      expect(s0.ready).toBe(true);
      expect(s0.db?.profiles.length).toBeGreaterThan(10);
      expect(mem.has(DEMO_DB_KEY)).toBe(true);
      expect(s0.session).toBeNull();
      expectCode(() => store.signInWithEmail("warden@hostelos.demo", "wrong"), "NOT_AUTHENTICATED");
      const session = store.signInWithEmail("warden@hostelos.demo", "demo1234");
      expect(session.profileId).toBe("p-warden-1");
      expect(store.getSnapshot().db?.auditLogs.at(-1)?.action).toBe("auth.sign_in");
      expect(mem.has(DEMO_SESSION_KEY)).toBe(true);
      // reload from storage restores the session
      const store2 = new DemoStore();
      store2.hydrate();
      expect(store2.getSnapshot().session?.profileId).toBe("p-warden-1");
      store2.signOut();
      expect(store2.getSnapshot().session).toBeNull();
      // inactive account cannot sign in
      expectCode(() => store2.signInWithEmail("warden5@hostelos.demo", "demo1234"), "FORBIDDEN");
      // dispatch applies commands as the signed-in actor
      store2.signInWithProfile("p-stu-001");
      const input = { ...validInput, expectedReturnAt: new Date(Date.now() + 3600_000).toISOString() };
      const db = store2.dispatch({ type: "request.submit", input });
      expect(db.requests.some((r) => r.studentId === "stu-001" && r.state === "PENDING")).toBe(true);
      expectCode(() => store2.dispatch({ type: "request.approve", requestId: db.requests.find((r) => r.studentId === "stu-001")!.id, expectedVersion: 1 }), "FORBIDDEN");
      // reset clears session and restores seed
      store2.reset(NOW);
      expect(store2.getSnapshot().session).toBeNull();
      expect(store2.getSnapshot().db?.requests.some((r) => r.studentId === "stu-001")).toBe(false);
      // recordSignIn audit via command
      const dbAuth = run(fresh(), "p-owner", { type: "auth.recordSignIn" });
      expect(dbAuth.auditLogs.at(-1)?.action).toBe("auth.sign_in");
    } finally {
      (globalThis as { window?: unknown }).window = prev;
    }
  });

  it("CM-23 mark read / mark all read only affect own notifications", () => {
    const db0 = fresh();
    const ownerUnread = db0.notifications.find((n) => n.recipientProfileId === "p-owner" && !n.readAt)!;
    expectCode(() => run(db0, "p-stu-001", { type: "notification.markRead", notificationId: ownerUnread.id }), "NOT_FOUND");
    const db1 = run(db0, "p-owner", { type: "notification.markRead", notificationId: ownerUnread.id });
    expect(db1.notifications.find((n) => n.id === ownerUnread.id)?.readAt).toBe(NOW.toISOString());
    const db2 = run(db1, "p-owner", { type: "notification.markAllRead" });
    expect(db2.notifications.filter((n) => n.recipientProfileId === "p-owner" && !n.readAt)).toHaveLength(0);
    // other users' notifications untouched
    const wardenNotifs = db0.notifications.filter((n) => n.recipientProfileId === "p-warden-1");
    expect(wardenNotifs.length).toBeGreaterThan(0);
    for (const n of wardenNotifs) {
      expect(db2.notifications.find((x) => x.id === n.id)?.readAt).toBe(n.readAt);
    }
  });

  it("CM-24 emergency report notifies active wardens of the student's hostel and writes audit", () => {
    const db0 = fresh();
    const db = run(db0, "p-stu-001", { type: "emergency.report", note: "Feeling unwell in room A-204" });
    const fresh_notifs = db.notifications.slice(db0.notifications.length);
    const emergency = fresh_notifs.filter((n) => n.type === "emergency");
    expect(emergency.some((n) => n.recipientProfileId === "p-warden-1" && n.hostelId === "h-kaveri")).toBe(true);
    expect(emergency.some((n) => n.recipientProfileId === "p-warden-2")).toBe(false);
    expect(emergency[0].body).toContain("Feeling unwell");
    expect(db.auditLogs.at(-1)?.action).toBe("emergency.report");
    expect(db.events.length).toBe(db0.events.length);
    expectCode(() => run(db0, "p-warden-1", { type: "emergency.report", note: "x" }), "FORBIDDEN");
  });

  it("preferences update validates and persists", () => {
    const db0 = fresh();
    const db1 = run(db0, "p-stu-001", { type: "preferences.update", patch: { language: "te", largeText: true, tutorialsSeen: ["a", "a", "b"] } });
    expect(db1.preferences["p-stu-001"].language).toBe("te");
    expect(db1.preferences["p-stu-001"].largeText).toBe(true);
    expect(db1.preferences["p-stu-001"].tutorialsSeen).toEqual(["a", "b"]);
    expect(db0.preferences["p-stu-001"].language).toBe("en");
    expectCode(() => run(db0, "p-stu-001", { type: "preferences.update", patch: { language: "fr" as never } }), "VALIDATION");
    expectCode(() => run(db0, null, { type: "preferences.update", patch: { language: "te" } }), "NOT_AUTHENTICATED");
  });

  it("profile.updateAvatar validates, updates only the caller's profile and audits", () => {
    const db0 = fresh();
    const png = "data:image/png;base64,iVBORw0KGgo=";
    const db1 = run(db0, "p-stu-001", { type: "profile.updateAvatar", dataUrl: png });
    expect(db1.profiles.find((p) => p.id === "p-stu-001")?.avatarUrl).toBe(png);
    expect(db1.profiles.find((p) => p.id === "p-stu-002")?.avatarUrl).toBeNull();
    expect(db0.profiles.find((p) => p.id === "p-stu-001")?.avatarUrl).toBeNull();
    expect(db1.auditLogs.at(-1)?.action).toBe("profile.update_avatar");
    expect(db1.auditLogs.at(-1)?.metadata).toEqual({ hasAvatar: true });
    // Monitor (read-only across hostels) can still manage their own photo.
    const jpeg = "data:image/jpeg;base64,/9j/4AAQ";
    const db2 = run(db0, "p-monitor", { type: "profile.updateAvatar", dataUrl: jpeg });
    expect(db2.profiles.find((p) => p.id === "p-monitor")?.avatarUrl).toBe(jpeg);
    // Owner and warden can update their own photos too.
    expect(run(db0, "p-owner", { type: "profile.updateAvatar", dataUrl: png }).profiles.find((p) => p.id === "p-owner")?.avatarUrl).toBe(png);
    expect(run(db0, "p-warden-1", { type: "profile.updateAvatar", dataUrl: png }).profiles.find((p) => p.id === "p-warden-1")?.avatarUrl).toBe(png);
    // Removal.
    const db3 = run(db1, "p-stu-001", { type: "profile.updateAvatar", dataUrl: null });
    expect(db3.profiles.find((p) => p.id === "p-stu-001")?.avatarUrl).toBeNull();
    expect(db3.auditLogs.at(-1)?.metadata).toEqual({ hasAvatar: false });
    // Validation.
    expectCode(() => run(db0, "p-stu-001", { type: "profile.updateAvatar", dataUrl: "data:text/html;base64,PHNjcmlwdD4=" }), "VALIDATION");
    expectCode(() => run(db0, "p-stu-001", { type: "profile.updateAvatar", dataUrl: "javascript:alert(1)" }), "VALIDATION");
    expectCode(() => run(db0, "p-stu-001", { type: "profile.updateAvatar", dataUrl: `data:image/png;base64,${"A".repeat(400001)}` }), "VALIDATION");
    expectCode(() => run(db0, "p-stu-001", { type: "profile.updateAvatar", dataUrl: "" }), "VALIDATION");
    // Inactive accounts and unauthenticated callers cannot upload.
    expectCode(() => run(db0, "p-warden-5", { type: "profile.updateAvatar", dataUrl: png }), "FORBIDDEN");
    expectCode(() => run(db0, null, { type: "profile.updateAvatar", dataUrl: png }), "NOT_AUTHENTICATED");
  });

  it("announcements: warden limited to assigned hostel; students notified", () => {
    const db0 = fresh();
    expectCode(() => run(db0, "p-warden-1", { type: "admin.announce", title: "Water cut", body: "No water tomorrow morning", hostelId: "h-godavari" }), "FORBIDDEN");
    const db1 = run(db0, "p-warden-1", { type: "admin.announce", title: "Water cut", body: "No water tomorrow morning", hostelId: "h-kaveri" });
    const ann = db1.announcements[0];
    expect(ann.hostelId).toBe("h-kaveri");
    const notif = db1.notifications.slice(db0.notifications.length);
    expect(notif.length).toBeGreaterThan(0);
    expect(notif.every((n) => n.type === "announcement" && n.hostelId === "h-kaveri")).toBe(true);
    expect(notif.some((n) => n.recipientProfileId === "p-stu-001")).toBe(true);
    expect(notif.some((n) => n.recipientProfileId === "p-stu-002")).toBe(false);
    expect(db1.auditLogs.at(-1)?.action).toBe("announcement.create");
  });
});
