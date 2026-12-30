import { describe, expect, it } from "vitest";
import { DomainError } from "../errors";
import {
  isCompanionOnRequest,
  MAX_GROUP_COMPANIONS,
  requestHasStudent,
  resolveParticipants,
  searchMates,
  studentHasActiveParticipation,
  validateGroupMemberIds,
} from "../group";
import type { DemoDb, ExitRequest } from "../types";
import { generateDemoDb } from "@/lib/data/seed";

const NOW = new Date("2026-12-28T10:00:00.000Z");

function fresh(): DemoDb {
  return structuredClone(generateDemoDb(NOW));
}

function expectDomainError(fn: () => unknown, code: string, field?: string): DomainError {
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

describe("group domain helpers", () => {
  it("resolves lead-first participants with fresh names and removes duplicates", () => {
    const db = fresh();
    const req = db.requests.find((r) => r.studentId === "stu-004");
    expect(req).toBeTruthy();
    const stale: ExitRequest = {
      ...(req as ExitRequest),
      participants: [
        { studentId: "stu-131", fullName: "Old Name", rollNo: "OLD", roomNumber: "OLD", isLead: false },
        { studentId: "stu-004", fullName: "Stale Lead", rollNo: "X", roomNumber: "X", isLead: true },
        { studentId: "stu-131", fullName: "Dup", rollNo: "DUP", roomNumber: "DUP", isLead: false },
      ],
    };
    const resolved = resolveParticipants(db, stale);
    expect(resolved.map((p) => p.studentId)).toEqual(["stu-004", "stu-131"]);
    expect(resolved[0].isLead).toBe(true);
    expect(resolved[1].isLead).toBe(false);
    expect(resolved[1].fullName).toBe("Kiran Kumar");
    expect(resolved[1].rollNo).toBe("24ME118");
    expect(resolved[1].roomNumber).toBe("A-205");
  });

  it("falls back to lead-only for legacy requests without participants", () => {
    const db = fresh();
    const legacy: ExitRequest = { ...db.requests[0] };
    delete legacy.participants;
    const resolved = resolveParticipants(db, legacy);
    expect(resolved).toHaveLength(1);
    expect(resolved[0].studentId).toBe(legacy.studentId);
    expect(resolved[0].isLead).toBe(true);
  });

  it("matches membership and companion status", () => {
    const db = fresh();
    const req = db.requests.find((r) => r.studentId === "stu-004") as ExitRequest;
    const grouped: ExitRequest = {
      ...req,
      participants: [
        { studentId: "stu-004", fullName: "Lead", rollNo: "L", roomNumber: "1", isLead: true },
        { studentId: "stu-131", fullName: "Kiran Kumar", rollNo: "24ME118", roomNumber: "A-205", isLead: false },
      ],
    };
    expect(requestHasStudent(grouped, "stu-004")).toBe(true);
    expect(requestHasStudent(grouped, "stu-131")).toBe(true);
    expect(requestHasStudent(grouped, "stu-001")).toBe(false);
    expect(isCompanionOnRequest(grouped, "stu-131")).toBe(true);
    expect(isCompanionOnRequest(grouped, "stu-004")).toBe(false);
  });

  it("treats companions as having active participation while the group request is active", () => {
    const db = fresh();
    const req = db.requests.find((r) => r.studentId === "stu-004" && r.state === "PENDING") as ExitRequest;
    const grouped: ExitRequest = {
      ...req,
      participants: [
        { studentId: "stu-004", fullName: "Lead", rollNo: "L", roomNumber: "1", isLead: true },
        { studentId: "stu-131", fullName: "Kiran Kumar", rollNo: "24ME118", roomNumber: "A-205", isLead: false },
      ],
    };
    const target = db.requests.findIndex((r) => r.id === req.id);
    db.requests[target] = grouped;
    expect(studentHasActiveParticipation(db, "stu-131")).toBe(true);
    expect(studentHasActiveParticipation(db, "stu-131", req.id)).toBe(false);
    expect(studentHasActiveParticipation(db, "stu-001")).toBe(false);
  });
});

describe("validateGroupMemberIds", () => {
  it("accepts same-hostel active companions and de-duplicates ids", () => {
    const db = fresh();
    expect(validateGroupMemberIds(db, "stu-001", null, [])).toEqual([]);
    expect(validateGroupMemberIds(db, "stu-001", null, ["stu-131", "stu-131"])).toEqual(["stu-131"]);
  });

  it("rejects more than 5 companions with a memberIds validation error", () => {
    const db = fresh();
    const companions = db.students
      .filter(
        (s) =>
          s.hostelId === "h-kaveri" &&
          s.id !== "stu-001" &&
          s.status === "active" &&
          !studentHasActiveParticipation(db, s.id),
      )
      .slice(0, MAX_GROUP_COMPANIONS + 1)
      .map((s) => s.id);
    expect(companions.length).toBe(MAX_GROUP_COMPANIONS + 1);
    expectDomainError(() => validateGroupMemberIds(db, "stu-001", null, companions), "VALIDATION", "memberIds");
  });

  it("rejects the lead, different-hostel companions, inactive companions and busy companions", () => {
    const db = fresh();
    expectDomainError(() => validateGroupMemberIds(db, "stu-001", null, ["stu-001"]), "VALIDATION", "memberIds");
    expectDomainError(() => validateGroupMemberIds(db, "stu-001", null, ["stu-002"]), "VALIDATION", "memberIds");
    // stu-004 has a seeded active request in Kaveri.
    expectDomainError(() => validateGroupMemberIds(db, "stu-001", null, ["stu-004"]), "VALIDATION", "memberIds");
    const inactive = fresh();
    const target = inactive.students.find((s) => s.id === "stu-131");
    expect(target).toBeTruthy();
    if (target) target.status = "inactive";
    expectDomainError(() => validateGroupMemberIds(inactive, "stu-001", null, ["stu-131"]), "VALIDATION", "memberIds");
    const inactiveLead = fresh();
    const lead = inactiveLead.students.find((s) => s.id === "stu-001");
    if (lead) lead.status = "inactive";
    expectDomainError(() => validateGroupMemberIds(inactiveLead, "stu-001", null, ["stu-131"]), "FORBIDDEN");
  });

  it("allows excluding the current request when validating a resubmit", () => {
    const db = fresh();
    const req = db.requests.find((r) => r.studentId === "stu-004" && r.state === "PENDING") as ExitRequest;
    const grouped: ExitRequest = {
      ...req,
      participants: [
        { studentId: "stu-004", fullName: "Lead", rollNo: "L", roomNumber: "1", isLead: true },
        { studentId: "stu-131", fullName: "Kiran Kumar", rollNo: "24ME118", roomNumber: "A-205", isLead: false },
      ],
    };
    db.requests[db.requests.findIndex((r) => r.id === req.id)] = grouped;
    expect(validateGroupMemberIds(db, "stu-004", req.id, ["stu-131"])).toEqual(["stu-131"]);
    expectDomainError(() => validateGroupMemberIds(db, "stu-004", null, ["stu-131"]), "VALIDATION", "memberIds");
  });
});

describe("searchMates", () => {
  it("returns same-hostel, active, available students excluding self and busy students", () => {
    const db = fresh();
    const all = searchMates(db, "stu-001", "");
    expect(all.length).toBeGreaterThan(0);
    expect(all.length).toBeLessThanOrEqual(20);
    expect(all.some((m) => m.id === "stu-001")).toBe(false);
    expect(all.some((m) => m.id === "stu-004")).toBe(false);
    expect(all.some((m) => m.id === "stu-002")).toBe(false);
    const kiran = searchMates(db, "stu-001", "Kiran Kumar");
    expect(kiran).toEqual([{ id: "stu-131", fullName: "Kiran Kumar", rollNo: "24ME118", roomNumber: "A-205" }]);
    expect(searchMates(db, "stu-001", "24ME118").map((m) => m.id)).toEqual(["stu-131"]);
    expect(searchMates(db, "stu-001", "A-205").map((m) => m.id)).toContain("stu-131");
    expect(searchMates(db, "stu-001", "no-such-mate-zzzz")).toEqual([]);
  });

  it("returns nothing for inactive students", () => {
    const db = fresh();
    const profile = db.profiles.find((p) => p.id === "p-stu-131");
    if (profile) profile.status = "inactive";
    expect(searchMates(db, "stu-001", "")).not.toContainEqual(expect.objectContaining({ id: "stu-131" }));
  });
});
