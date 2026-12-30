import { describe, expect, it } from "vitest";
import { DomainError } from "@/lib/domain/errors";
import { searchMates } from "@/lib/domain/group";
import type { DemoDb, ExitRequest } from "@/lib/domain/types";
import { applyCommand, type Command } from "../commands";
import {
  activeRequestOfStudent,
  correctionsForProfile,
  requestView,
  requestsForProfile,
  requestsOfStudent,
} from "../queries";
import { DEMO_DB_VERSION, generateDemoDb } from "../seed";

const NOW = new Date("2026-12-28T10:00:00.000Z");
const PLUS = (min: number) => new Date(NOW.getTime() + min * 60000).toISOString();

const validInput = {
  destination: "State Central Library, Afzalgunj",
  reasonCategory: "academic",
  reasonText: "Need reference books for the mini project.",
  expectedReturnAt: PLUS(180),
  notes: "Back before dinner",
  hasPhotoEvidence: false,
  isEmergency: false,
};

function fresh(): DemoDb {
  return structuredClone(generateDemoDb(NOW));
}

function run(db: DemoDb, profileId: string | null, command: Command, now: Date = NOW): DemoDb {
  return applyCommand(db, profileId, command, now);
}

function expectCode(fn: () => unknown, code: string, field?: string): DomainError {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(DomainError);
    const domain = error as DomainError;
    expect(domain.code).toBe(code);
    if (field !== undefined) expect(domain.field).toBe(field);
    return domain;
  }
  throw new Error(`Expected DomainError ${code} but nothing was thrown`);
}

function requestOf(db: DemoDb, id: string): ExitRequest {
  const found = db.requests.find((r) => r.id === id);
  if (!found) throw new Error(`missing request ${id}`);
  return found;
}

describe("group exit requests — seed and queries", () => {
  it("bumps the demo DB version and offers a same-hostel companion login", () => {
    expect(DEMO_DB_VERSION).toBe(4);
    const db = fresh();
    expect(searchMates(db, "stu-001", "Kiran Kumar")).toEqual([
      { id: "stu-131", fullName: "Kiran Kumar", rollNo: "24ME118", roomNumber: "A-205" },
    ]);
    expect(db.profiles.find((p) => p.id === "p-stu-131")?.email).toBe("student4@hostelos.demo");
  });

  it("makes a group request visible to companions and resolves fresh participant details", () => {
    const db0 = fresh();
    const db = run(db0, "p-stu-001", {
      type: "request.submit",
      input: { ...validInput, memberIds: ["stu-131"] },
    });
    const req = db.requests.find((r) => r.studentId === "stu-001");
    expect(req).toBeTruthy();
    if (!req) return;
    expect(req.participants?.map((p) => [p.studentId, p.isLead])).toEqual([
      ["stu-001", true],
      ["stu-131", false],
    ]);
    expect(requestsForProfile(db, "p-stu-131").map((r) => r.id)).toContain(req.id);
    expect(requestsOfStudent(db, "stu-131").map((r) => r.id)).toContain(req.id);
    expect(activeRequestOfStudent(db, "stu-131")?.id).toBe(req.id);
    const view = requestView(db, req.id);
    expect(view?.participants).toHaveLength(2);
    expect(view?.participants[1].fullName).toBe("Kiran Kumar");
    // Companion has no cross-student profile read: query helper still resolves fresh names.
    expect(db0.requests.some((r) => r.id === req.id)).toBe(false);
  });
});

describe("group exit requests — draft, submit and resubmit", () => {
  it("saves a draft with companions, preserves them when omitted, and replaces when provided", () => {
    const db1 = run(fresh(), "p-stu-001", {
      type: "request.saveDraft",
      input: { destination: "Library", memberIds: ["stu-131"] },
    });
    const draft1 = db1.requests.find((r) => r.studentId === "stu-001") as ExitRequest;
    expect(draft1.participants?.map((p) => p.studentId)).toEqual(["stu-001", "stu-131"]);
    expect(db1.auditLogs.at(-1)?.metadata).toMatchObject({ memberIds: ["stu-131"], groupSize: 2 });

    const db2 = run(db1, "p-stu-001", {
      type: "request.saveDraft",
      input: { notes: "Updated notes" },
    });
    expect(requestOf(db2, draft1.id).participants?.map((p) => p.studentId)).toEqual(["stu-001", "stu-131"]);

    const db3 = run(db2, "p-stu-001", {
      type: "request.saveDraft",
      input: { memberIds: [] },
    });
    expect(requestOf(db3, draft1.id).participants?.map((p) => p.studentId)).toEqual(["stu-001"]);
  });

  it("submits a group request with warden title/body, companion notice, audit metadata and membership", () => {
    const db = run(fresh(), "p-stu-001", {
      type: "request.submit",
      input: { ...validInput, memberIds: ["stu-131"] },
    });
    const req = db.requests.find((r) => r.studentId === "stu-001") as ExitRequest;
    expect(req.state).toBe("PENDING");
    const audit = db.auditLogs.at(-1);
    expect(audit?.action).toBe("request.submit");
    expect(audit?.metadata).toMatchObject({ memberIds: ["stu-131"], groupSize: 2 });
    const wardenNote = db.notifications.find(
      (n) => n.requestId === req.id && n.recipientProfileId === "p-warden-1",
    );
    expect(wardenNote?.title).toBe("New group exit request: Arjun Reddy +1");
    expect(wardenNote?.body).toContain("group of 2");
    const companionNote = db.notifications.find(
      (n) => n.requestId === req.id && n.recipientProfileId === "p-stu-131",
    );
    expect(companionNote?.type).toBe("request_submitted");
    expect(companionNote?.title).toBe("Added to group exit request");
    expect(companionNote?.link).toBe(`/student/requests/${req.id}`);
    expect(
      db.notifications.some((n) => n.recipientProfileId === "p-stu-001" && n.type === "request_submitted"),
    ).toBe(false);

    // Companion cannot start a duplicate active request now that they are in the group.
    expectCode(
      () =>
        run(db, "p-stu-131", {
          type: "request.submit",
          input: { ...validInput, destination: "Another place" },
        }),
      "DUPLICATE_ACTIVE_REQUEST",
    );
  });

  it("rejects invalid companions with the memberIds field", () => {
    expectCode(
      () =>
        run(fresh(), "p-stu-001", {
          type: "request.submit",
          input: { ...validInput, memberIds: ["stu-001"] },
        }),
      "VALIDATION",
      "memberIds",
    );
    expectCode(
      () =>
        run(fresh(), "p-stu-001", {
          type: "request.submit",
          input: { ...validInput, memberIds: ["stu-002"] },
        }),
      "VALIDATION",
      "memberIds",
    );
    expectCode(
      () =>
        run(fresh(), "p-stu-001", {
          type: "request.submit",
          input: { ...validInput, memberIds: ["stu-004"] },
        }),
      "VALIDATION",
      "memberIds",
    );
  });

  it("mirrors decisions and lifecycle notifications to companions but keeps mutations lead-only", () => {
    const submitted = run(fresh(), "p-stu-001", {
      type: "request.submit",
      input: { ...validInput, memberIds: ["stu-131"] },
    });
    const req = submitted.requests.find((r) => r.studentId === "stu-001") as ExitRequest;
    expectCode(
      () =>
        run(submitted, "p-stu-131", {
          type: "request.cancel",
          requestId: req.id,
          expectedVersion: req.version,
          reason: "Changed mind",
        }),
      "FORBIDDEN",
    );
    expectCode(
      () =>
        run(submitted, "p-stu-131", {
          type: "request.resubmit",
          requestId: req.id,
          expectedVersion: req.version,
          input: validInput,
        }),
      "FORBIDDEN",
    );
    expectCode(
      () =>
        run(submitted, "p-stu-131", {
          type: "correction.request",
          requestId: req.id,
          reason: "Please correct my destination",
          proposedChanges: { destination: "Somewhere else" },
        }),
      "FORBIDDEN",
    );

    const approved = run(submitted, "p-warden-1", {
      type: "request.approve",
      requestId: req.id,
      expectedVersion: req.version,
      note: "Approved for the group",
    });
    for (const profileId of ["p-stu-001", "p-stu-131"]) {
      const note = approved.notifications.find(
        (n) => n.requestId === req.id && n.recipientProfileId === profileId && n.type === "request_approved",
      );
      expect(note, `approval notification for ${profileId}`).toBeTruthy();
    }

    const verifiedExit = run(approved, "p-warden-1", {
      type: "movement.verifyExit",
      requestId: req.id,
      expectedVersion: requestOf(approved, req.id).version,
    });
    for (const profileId of ["p-stu-001", "p-stu-131"]) {
      expect(
        verifiedExit.notifications.some(
          (n) => n.requestId === req.id && n.recipientProfileId === profileId && n.type === "exit_verified",
        ),
      ).toBe(true);
    }
  });

  it("preserves companions on resubmit without memberIds and replaces them when provided", () => {
    const submitted = run(fresh(), "p-stu-001", {
      type: "request.submit",
      input: { ...validInput, memberIds: ["stu-131"] },
    });
    const req = submitted.requests.find((r) => r.studentId === "stu-001") as ExitRequest;
    const clarified = run(submitted, "p-warden-1", {
      type: "request.clarify",
      requestId: req.id,
      expectedVersion: req.version,
      note: "Please share more details.",
    });
    const clarifiedReq = requestOf(clarified, req.id);
    expect(clarifiedReq.state).toBe("NEEDS_CLARIFICATION");

    const resubmitted = run(clarified, "p-stu-001", {
      type: "request.resubmit",
      requestId: req.id,
      expectedVersion: clarifiedReq.version,
      input: { ...validInput, notes: "Added details" },
    });
    const after = requestOf(resubmitted, req.id);
    expect(after.state).toBe("PENDING");
    expect(after.participants?.map((p) => p.studentId)).toEqual(["stu-001", "stu-131"]);
    const resubmitAudit = resubmitted.auditLogs.find((a) => a.action === "request.resubmit" && a.entityId === req.id);
    expect(resubmitAudit?.metadata).toMatchObject({ memberIds: ["stu-131"], groupSize: 2 });
    const wardenNote = resubmitted.notifications
      .filter((n) => n.requestId === req.id && n.recipientProfileId === "p-warden-1")
      .at(-1);
    expect(wardenNote?.title).toContain("resubmitted a group request (+1)");
    expect(
      resubmitted.notifications.some(
        (n) =>
          n.requestId === req.id &&
          n.recipientProfileId === "p-stu-131" &&
          n.type === "request_resubmitted" &&
          n.title === "Group exit request updated",
      ),
    ).toBe(true);

    // Resubmit with explicit [] removes the companion.
    const clarified2 = run(
      resubmitted,
      "p-warden-1",
      {
        type: "request.clarify",
        requestId: req.id,
        expectedVersion: after.version,
        note: "One more question.",
      },
    );
    const current2 = requestOf(clarified2, req.id);
    const solo = run(clarified2, "p-stu-001", {
      type: "request.resubmit",
      requestId: req.id,
      expectedVersion: current2.version,
      input: { ...validInput, memberIds: [] },
    });
    expect(requestOf(solo, req.id).participants?.map((p) => p.studentId)).toEqual(["stu-001"]);
    expect(activeRequestOfStudent(solo, "stu-131")).toBeNull();
  });

  it("mirrors correction review notifications to companions when the lead requested it", () => {
    const submitted = run(fresh(), "p-stu-001", {
      type: "request.submit",
      input: { ...validInput, memberIds: ["stu-131"] },
    });
    const req = submitted.requests.find((r) => r.studentId === "stu-001") as ExitRequest;
    const corrected = run(submitted, "p-stu-001", {
      type: "correction.request",
      requestId: req.id,
      reason: "Need to update my destination",
      proposedChanges: { destination: "Updated Library" },
    });
    const corr = corrected.corrections.at(-1);
    expect(corr).toBeTruthy();
    if (!corr) return;
    expect(correctionsForProfile(corrected, "p-stu-131").some((c) => c.id === corr.id)).toBe(true);
    const reviewed = run(corrected, "p-owner", {
      type: "correction.review",
      correctionId: corr.id,
      approve: true,
      note: "Verified",
    });
    for (const profileId of ["p-stu-001", "p-stu-131"]) {
      expect(
        reviewed.notifications.some(
          (n) => n.requestId === req.id && n.recipientProfileId === profileId && n.type === "correction",
        ),
      ).toBe(true);
    }
  });
});
