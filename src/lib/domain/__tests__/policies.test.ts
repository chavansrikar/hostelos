import { describe, expect, it } from "vitest";
import { generateDemoDb } from "@/lib/data/seed";
import { DomainError } from "../errors";
import { assertCan, buildActor, can, isManager } from "../policies";

const NOW = new Date("2026-12-28T10:00:00.000Z");
const db = generateDemoDb(NOW);

const student = buildActor(db, "p-stu-001")!; // Arjun, Kaveri
const otherStudent = buildActor(db, "p-stu-002")!; // Rohit, Godavari
const wardenKaveri = buildActor(db, "p-warden-1")!; // assigned h-kaveri
const inactiveWarden = buildActor(db, "p-warden-5")!; // inactive, h-godavari
const owner = buildActor(db, "p-owner")!;

describe("authorization policies (AU-01..AU-10)", () => {
  it("AU-01 student creates requests only for self", () => {
    expect(can(student, "request.create")).toBe(true);
    expect(can(wardenKaveri, "request.create")).toBe(false);
    expect(can(owner, "request.create")).toBe(false);
  });

  it("AU-02 student reads only own request", () => {
    expect(can(student, "request.read", { requestStudentId: "stu-001", requestHostelId: "h-kaveri" })).toBe(true);
    expect(can(student, "request.read", { requestStudentId: "stu-004", requestHostelId: "h-kaveri" })).toBe(false);
    expect(can(otherStudent, "request.read", { requestStudentId: "stu-001", requestHostelId: "h-kaveri" })).toBe(false);
  });

  it("AU-03 warden approves/verifies only assigned hostel", () => {
    expect(can(wardenKaveri, "request.decide", { requestHostelId: "h-kaveri", requestState: "PENDING" })).toBe(true);
    expect(can(wardenKaveri, "request.decide", { requestHostelId: "h-godavari", requestState: "PENDING" })).toBe(false);
    expect(can(wardenKaveri, "movement.verify_exit", { requestHostelId: "h-kaveri", requestState: "APPROVED" })).toBe(true);
    expect(can(wardenKaveri, "movement.verify_exit", { requestHostelId: "h-krishna", requestState: "APPROVED" })).toBe(false);
    expect(can(wardenKaveri, "movement.verify_return", { requestHostelId: "h-godavari", requestState: "RETURN_PENDING" })).toBe(false);
  });

  it("AU-04 warden with two hostels allowed for both", () => {
    const multi = { ...wardenKaveri, wardenHostelIds: ["h-kaveri", "h-godavari"] };
    expect(can(multi, "request.decide", { requestHostelId: "h-kaveri", requestState: "PENDING" })).toBe(true);
    expect(can(multi, "request.decide", { requestHostelId: "h-godavari", requestState: "PENDING" })).toBe(true);
    expect(can(multi, "request.decide", { requestHostelId: "h-krishna", requestState: "PENDING" })).toBe(false);
  });

  it("AU-05 super admin cannot approve/reject/verify/cancel", () => {
    expect(can(owner, "request.decide", { requestHostelId: "h-kaveri", requestState: "PENDING" })).toBe(false);
    expect(can(owner, "movement.verify_exit", { requestHostelId: "h-kaveri", requestState: "APPROVED" })).toBe(false);
    expect(can(owner, "movement.verify_return", { requestHostelId: "h-kaveri", requestState: "RETURN_PENDING" })).toBe(false);
    expect(can(owner, "request.cancel", { requestStudentId: "stu-001", requestState: "PENDING" })).toBe(false);
    expect(can(owner, "request.confirm_return", { requestStudentId: "stu-001", requestState: "EXIT_VERIFIED" })).toBe(false);
    expect(can(owner, "request.read", { requestHostelId: "h-kaveri", requestStudentId: "stu-001" })).toBe(true);
  });

  it("AU-06 student cannot approve/verify", () => {
    expect(can(student, "request.decide", { requestHostelId: "h-kaveri", requestState: "PENDING" })).toBe(false);
    expect(can(student, "movement.verify_exit", { requestHostelId: "h-kaveri", requestState: "APPROVED" })).toBe(false);
    expect(can(student, "movement.verify_return", { requestHostelId: "h-kaveri", requestState: "RETURN_PENDING" })).toBe(false);
  });

  it("AU-07 warden/owner cannot confirm return or submit for a student", () => {
    expect(can(wardenKaveri, "request.confirm_return", { requestStudentId: "stu-001", requestState: "EXIT_VERIFIED" })).toBe(false);
    expect(can(owner, "request.confirm_return", { requestStudentId: "stu-001", requestState: "EXIT_VERIFIED" })).toBe(false);
    expect(can(otherStudent, "request.confirm_return", { requestStudentId: "stu-001", requestState: "EXIT_VERIFIED" })).toBe(false);
    expect(can(student, "request.confirm_return", { requestStudentId: "stu-001", requestState: "EXIT_VERIFIED" })).toBe(true);
    expect(can(student, "request.confirm_return", { requestStudentId: "stu-001", requestState: "APPROVED" })).toBe(false);
    expect(can(student, "request.confirm_return", { requestStudentId: "stu-001", requestState: "OVERDUE" })).toBe(true);
  });

  it("AU-08 super admin manages admin resources; others denied", () => {
    for (const action of ["hostel.manage", "student.manage", "warden.manage", "settings.manage", "audit.read", "correction.review"] as const) {
      expect(can(owner, action)).toBe(true);
      expect(can(wardenKaveri, action)).toBe(false);
      expect(can(student, action)).toBe(false);
    }
    expect(can(owner, "report.read", { hostelId: "h-kaveri" })).toBe(true);
    expect(can(wardenKaveri, "report.read", { hostelId: "h-kaveri" })).toBe(true);
    expect(can(wardenKaveri, "report.read", { hostelId: "h-godavari" })).toBe(false);
    expect(can(student, "report.read")).toBe(false);
    expect(can(wardenKaveri, "student.read", { studentId: "stu-001", studentHostelId: "h-kaveri" })).toBe(true);
    expect(can(wardenKaveri, "student.read", { studentId: "stu-002", studentHostelId: "h-godavari" })).toBe(false);
    expect(can(wardenKaveri, "guardian.read", { studentId: "stu-001", studentHostelId: "h-kaveri" })).toBe(false);
    expect(can(student, "guardian.read", { studentId: "stu-001" })).toBe(true);
    expect(can(otherStudent, "guardian.read", { studentId: "stu-001" })).toBe(false);
  });

  it("AU-09 inactive profiles are denied everything", () => {
    expect(can(inactiveWarden, "request.decide", { requestHostelId: "h-godavari", requestState: "PENDING" })).toBe(false);
    expect(can(inactiveWarden, "movement.verify_exit", { requestHostelId: "h-godavari", requestState: "APPROVED" })).toBe(false);
    expect(can(inactiveWarden, "request.read", { requestHostelId: "h-godavari" })).toBe(false);
    const inactiveStudent = { ...student, status: "inactive" as const };
    expect(can(inactiveStudent, "request.create")).toBe(false);
    expect(can(null, "request.read")).toBe(false);
    expect(() => assertCan(wardenKaveri, "request.decide", { requestHostelId: "h-godavari" })).toThrow(DomainError);
    expect(() => assertCan(null, "request.create")).toThrow(/sign in/i);
  });

  it("AU-10 corrections: super admin reviews; warden/owner-student request within scope", () => {
    expect(can(owner, "correction.review")).toBe(true);
    expect(can(wardenKaveri, "correction.review")).toBe(false);
    expect(can(student, "correction.review")).toBe(false);
    expect(can(wardenKaveri, "correction.request", { requestHostelId: "h-kaveri", requestStudentId: "stu-001", requestState: "RETURNED" })).toBe(true);
    expect(can(wardenKaveri, "correction.request", { requestHostelId: "h-godavari", requestStudentId: "stu-002", requestState: "RETURNED" })).toBe(false);
    expect(can(student, "correction.request", { requestHostelId: "h-kaveri", requestStudentId: "stu-001", requestState: "RETURNED" })).toBe(true);
    expect(can(student, "correction.request", { requestHostelId: "h-kaveri", requestStudentId: "stu-004", requestState: "RETURNED" })).toBe(false);
    expect(can(owner, "correction.request", { requestHostelId: "h-godavari", requestStudentId: "stu-002", requestState: "RETURNED" })).toBe(true);
    expect(can(wardenKaveri, "correction.request", { requestHostelId: "h-kaveri", requestStudentId: "stu-001", requestState: "PENDING" })).toBe(true);
  });

  it("buildActor resolves student/warden context", () => {
    expect(student.studentId).toBe("stu-001");
    expect(wardenKaveri.wardenHostelIds).toEqual(["h-kaveri"]);
    expect(wardenKaveri.wardenStatus).toBe("active");
    expect(inactiveWarden.wardenStatus).toBe("inactive");
    expect(buildActor(db, "p-missing")).toBeNull();
  });
});

describe("assistant monitor (semi-admin) policies (AU-11)", () => {
  const monitor = buildActor(db, "p-monitor")!;
  const deactivatedMonitor = { ...monitor, status: "inactive" as const };

  it("monitor is a manager: hostel, warden, staff, canteen and print management", () => {
    expect(isManager(owner)).toBe(true);
    expect(isManager(monitor)).toBe(true);
    expect(isManager(wardenKaveri)).toBe(false);
    expect(isManager(student)).toBe(false);
    expect(isManager(deactivatedMonitor)).toBe(false);
    for (const action of ["hostel.manage", "warden.manage", "staff.manage", "canteen.manage", "print.manage"] as const) {
      expect(can(monitor, action)).toBe(true);
      expect(can(owner, action)).toBe(true);
      expect(can(wardenKaveri, action)).toBe(false);
      expect(can(student, action)).toBe(false);
      expect(can(deactivatedMonitor, action)).toBe(false);
    }
  });

  it("monitor keeps oversight read (audit, requests, students, reports) across hostels", () => {
    expect(can(monitor, "audit.read")).toBe(true);
    expect(can(monitor, "request.read", { requestHostelId: "h-kaveri", requestStudentId: "stu-001" })).toBe(true);
    expect(can(monitor, "report.read", { hostelId: "h-kaveri" })).toBe(true);
    expect(can(monitor, "student.read", { studentId: "stu-001", studentHostelId: "h-kaveri" })).toBe(true);
    expect(can(monitor, "emergency.read", { emergencyHostelId: "h-godavari" })).toBe(true);
    // Oversight does not grant warden-only field actions.
    expect(can(monitor, "request.decide", { requestHostelId: "h-kaveri", requestState: "PENDING" })).toBe(false);
    expect(can(monitor, "movement.verify_exit", { requestHostelId: "h-kaveri", requestState: "APPROVED" })).toBe(false);
    expect(can(monitor, "movement.verify_return", { requestHostelId: "h-kaveri", requestState: "RETURN_PENDING" })).toBe(false);
  });

  it("owner-only actions stay closed to the monitor", () => {
    for (const action of ["student.manage", "monitor.manage", "settings.manage", "correction.review"] as const) {
      expect(can(owner, action)).toBe(true);
      expect(can(monitor, action)).toBe(false);
      expect(can(wardenKaveri, action)).toBe(false);
      expect(can(student, action)).toBe(false);
    }
  });

  it("any active signed-in user can order canteen and submit print jobs; inactive cannot", () => {
    for (const actor of [student, otherStudent, wardenKaveri, monitor, owner]) {
      expect(can(actor, "canteen.order")).toBe(true);
      expect(can(actor, "print.submit")).toBe(true);
    }
    expect(can(deactivatedMonitor, "canteen.order")).toBe(false);
    expect(can(deactivatedMonitor, "print.submit")).toBe(false);
    expect(can(inactiveWarden, "canteen.order")).toBe(false);
    expect(can(null, "print.submit")).toBe(false);
    expect(can({ ...student, status: "inactive" }, "canteen.order")).toBe(false);
  });
});
