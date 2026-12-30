import { describe, expect, it } from "vitest";
import { DomainError } from "@/lib/domain/errors";
import type { CanteenOrder, DemoDb, PrintJob, StaffMember } from "@/lib/domain/types";
import { applyCommand, type Command } from "../commands";
import { generateDemoDb } from "../seed";

const NOW = new Date("2026-12-28T10:00:00.000Z");
const NEXT = new Date("2026-12-28T10:05:00.000Z");

function fresh(): DemoDb {
  return structuredClone(generateDemoDb(NOW));
}

function run(db: DemoDb, profileId: string | null, command: Command, now: Date = NOW): DemoDb {
  return applyCommand(db, profileId, command, now);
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

const OWNER = "p-owner";
const MONITOR = "p-monitor";
const WARDEN = "p-warden-1";
const STUDENT = "p-stu-001";
const OTHER_STUDENT = "p-stu-002";

function order(db: DemoDb, id: string): CanteenOrder {
  const o = db.canteenOrders.find((x) => x.id === id);
  if (!o) throw new Error(`missing order ${id}`);
  return o;
}

function job(db: DemoDb, id: string): PrintJob {
  const j = db.printJobs.find((x) => x.id === id);
  if (!j) throw new Error(`missing job ${id}`);
  return j;
}

describe("assistant monitor (semi-admin) permissions (MON-01)", () => {
  it("owner creates an active monitor with preferences + audit; duplicates rejected", () => {
    const db0 = fresh();
    const db = run(db0, OWNER, {
      type: "admin.createMonitor",
      input: { fullName: "Sneha Kulkarni", email: "Sneha.K@hostelos.demo", phone: "+91 90000 11111" },
    });
    const profile = db.profiles.find((p) => p.email === "sneha.k@hostelos.demo");
    expect(profile).toBeDefined();
    expect(profile!.role).toBe("monitor");
    expect(profile!.status).toBe("active");
    expect(profile!.fullName).toBe("Sneha Kulkarni");
    expect(db.preferences[profile!.id]).toBeDefined();
    expect(db.auditLogs.at(-1)).toMatchObject({
      action: "monitor.create",
      entityType: "profile",
      entityId: profile!.id,
      actorProfileId: OWNER,
    });

    expectCode(
      () =>
        run(db, OWNER, {
          type: "admin.createMonitor",
          input: { fullName: "Duplicate", email: "sneha.k@hostelos.demo", phone: "" },
        }),
      "VALIDATION",
    );
    expectCode(
      () =>
        run(db, OWNER, {
          type: "admin.createMonitor",
          input: { fullName: "X", email: "not-an-email", phone: "" },
        }),
      "VALIDATION",
    );
  });

  it("only the owner can create or toggle monitors; toggling non-monitors is rejected", () => {
    const db = fresh();
    for (const actor of [MONITOR, WARDEN, STUDENT]) {
      expectCode(
        () =>
          run(db, actor, {
            type: "admin.createMonitor",
            input: { fullName: "Blocked User", email: "blocked@hostelos.demo", phone: "" },
          }),
        "FORBIDDEN",
      );
      expectCode(
        () => run(db, actor, { type: "admin.setMonitorStatus", profileId: "p-monitor", status: "inactive" }),
        "FORBIDDEN",
      );
    }
    const next = run(db, OWNER, { type: "admin.setMonitorStatus", profileId: MONITOR, status: "inactive" });
    expect(next.profiles.find((p) => p.id === MONITOR)!.status).toBe("inactive");
    expect(next.auditLogs.at(-1)).toMatchObject({ action: "monitor.status", entityId: MONITOR });
    // Deactivated monitor loses manager powers immediately.
    expectCode(
      () =>
        run(next, MONITOR, {
          type: "admin.createHostel",
          input: { name: "Blocked Hostel", code: "BLK", type: "boys", capacity: 10, campusId: "campus-1" },
        }),
      "FORBIDDEN",
    );
    expectCode(
      () => run(next, OWNER, { type: "admin.setMonitorStatus", profileId: STUDENT, status: "inactive" }),
      "NOT_FOUND",
    );
  });

  it("monitor can create hostels but wardens/students cannot", () => {
    const db0 = fresh();
    const campusId = db0.campuses[0].id;
    const db = run(db0, MONITOR, {
      type: "admin.createHostel",
      input: { name: "Saraswati Girls Hostel", code: "SRS", type: "girls", capacity: 120, campusId, address: "ACE Campus" },
    });
    const hostel = db.hostels.find((h) => h.code === "SRS");
    expect(hostel).toBeDefined();
    expect(hostel!.name).toBe("Saraswati Girls Hostel");
    expect(hostel!.status).toBe("active");
    expect(db.auditLogs.at(-1)).toMatchObject({ action: "hostel.create", entityId: hostel!.id, actorProfileId: MONITOR });
    for (const actor of [WARDEN, STUDENT]) {
      expectCode(
        () =>
          run(db, actor, {
            type: "admin.createHostel",
            input: { name: "Nope Hostel", code: "NOPE", type: "boys", capacity: 10, campusId },
          }),
        "FORBIDDEN",
      );
    }
    // Monitor can also update/archive the hostel it created.
    const updated = run(db, MONITOR, {
      type: "admin.updateHostel",
      hostelId: hostel!.id,
      patch: { capacity: 150 },
    });
    expect(updated.hostels.find((h) => h.id === hostel!.id)!.capacity).toBe(150);
  });

  it("generates one warden per click with unique email, profile, employee ID and hostel link", () => {
    const db0 = fresh();
    const campusId = db0.campuses[0].id;
    let db = run(db0, MONITOR, {
      type: "admin.createHostel",
      input: { name: "Saraswati Girls Hostel", code: "SRS", type: "girls", capacity: 120, campusId },
    });
    const hostel = db.hostels.find((h) => h.code === "SRS")!;
    const wardensBefore = db.wardens.length;
    db = run(db, MONITOR, { type: "admin.generateWardens", hostelId: hostel.id });
    expect(db.wardens).toHaveLength(wardensBefore + 1);
    const first = db.wardens.at(-1)!;
    const profile1 = db.profiles.find((p) => p.id === first.profileId)!;
    expect(profile1.role).toBe("warden");
    expect(profile1.status).toBe("active");
    expect(profile1.email).toBe("warden.srs.1@hostelos.demo");
    expect(first.hostelIds).toEqual([hostel.id]);
    expect(first.status).toBe("active");
    expect(first.employeeId).toMatch(/^W-\d+$/);
    expect(db.preferences[profile1.id]).toBeDefined();
    expect(db.auditLogs.at(-1)).toMatchObject({ action: "warden.generate", entityId: first.id, actorProfileId: MONITOR });

    db = run(db, MONITOR, { type: "admin.generateWardens", hostelId: hostel.id }, NEXT);
    const second = db.wardens.at(-1)!;
    const profile2 = db.profiles.find((p) => p.id === second.profileId)!;
    expect(profile2.email).toBe("warden.srs.2@hostelos.demo");
    expect(profile2.id).not.toBe(profile1.id);
    expect(second.employeeId).not.toBe(first.employeeId);

    expectCode(() => run(db, STUDENT, { type: "admin.generateWardens", hostelId: hostel.id }), "FORBIDDEN");
    expectCode(() => run(db, MONITOR, { type: "admin.generateWardens", hostelId: "h-missing" }), "VALIDATION");
  });

  it("monitor can create/assign existing wardens and assign or generate staff for a hostel", () => {
    const db0 = fresh();
    let db = run(db0, MONITOR, { type: "admin.generateWardens", hostelId: "h-kaveri" });
    const generated = db.wardens.at(-1)!;
    // Reassign the newly generated warden to h-godavari as well (keeps existing assignments).
    db = run(db, MONITOR, {
      type: "admin.setWardenHostels",
      wardenId: generated.id,
      hostelIds: ["h-kaveri", "h-godavari"],
    });
    expect(db.wardens.find((w) => w.id === generated.id)!.hostelIds).toEqual(["h-kaveri", "h-godavari"]);

    // Create staff
    const staffCount = db.staff.length;
    db = run(db, MONITOR, {
      type: "admin.createStaff",
      input: { hostelId: "h-kaveri", fullName: "Ravi Shankar", role: "cook", employeeId: "", phone: "+91 90000 22222" },
    });
    expect(db.staff).toHaveLength(staffCount + 1);
    const created = db.staff.at(-1) as StaffMember;
    expect(created.fullName).toBe("Ravi Shankar");
    expect(created.role).toBe("cook");
    expect(created.hostelId).toBe("h-kaveri");
    expect(created.status).toBe("active");
    expect(created.employeeId).toMatch(/^S-\d+$/);
    expect(db.auditLogs.at(-1)).toMatchObject({ action: "staff.create", entityId: created.id, actorProfileId: MONITOR });

    // Duplicate explicit employee id rejected
    expectCode(
      () =>
        run(db, MONITOR, {
          type: "admin.createStaff",
          input: { hostelId: "h-kaveri", fullName: "Duplicate ID", role: "cook", employeeId: created.employeeId, phone: "" },
        }),
      "VALIDATION",
    );
    // Invalid role rejected
    expectCode(
      () =>
        run(db, MONITOR, {
          type: "admin.createStaff",
          input: { hostelId: "h-kaveri", fullName: "Bad Role", role: "astronaut", employeeId: "", phone: "" },
        }),
      "VALIDATION",
    );

    // Generate staff
    db = run(db, MONITOR, { type: "admin.generateStaff", hostelId: "h-kaveri", role: "security" });
    const generatedStaff = db.staff.at(-1)!;
    expect(generatedStaff.hostelId).toBe("h-kaveri");
    expect(generatedStaff.role).toBe("security");
    expect(generatedStaff.status).toBe("active");
    expect(db.staff.some((s) => s.id !== generatedStaff.id && s.fullName === generatedStaff.fullName)).toBe(false);
    expect(db.auditLogs.at(-1)).toMatchObject({ action: "staff.generate", entityId: generatedStaff.id });

    // Update staff status (toggle active/inactive) and move hostel via assignStaff
    db = run(db, MONITOR, { type: "admin.updateStaff", staffId: generatedStaff.id, patch: { status: "inactive" } });
    expect(db.staff.find((s) => s.id === generatedStaff.id)!.status).toBe("inactive");
    db = run(db, MONITOR, { type: "admin.assignStaff", staffId: generatedStaff.id, hostelId: "h-krishna" });
    expect(db.staff.find((s) => s.id === generatedStaff.id)!.hostelId).toBe("h-krishna");
    expect(db.auditLogs.at(-1)).toMatchObject({ action: "staff.assign", entityId: generatedStaff.id });

    // Non-managers are rejected for all staff operations.
    for (const actor of [WARDEN, STUDENT]) {
      expectCode(() => run(db, actor, { type: "admin.generateStaff", hostelId: "h-kaveri", role: "cook" }), "FORBIDDEN");
      expectCode(() => run(db, actor, { type: "admin.assignStaff", staffId: generatedStaff.id, hostelId: "h-kaveri" }), "FORBIDDEN");
      expectCode(
        () =>
          run(db, actor, {
            type: "admin.createStaff",
            input: { hostelId: "h-kaveri", fullName: "Nope Person", role: "cook", employeeId: "", phone: "" },
          }),
        "FORBIDDEN",
      );
    }
  });

  it("monitor keeps owner-only actions locked (students, settings, corrections, monitors)", () => {
    const db = fresh();
    expectCode(
      () =>
        run(db, MONITOR, {
          type: "admin.createStudent",
          input: { fullName: "New Student", rollNo: "23NEW001", departmentId: db.departments[0].id, year: 1, hostelId: "h-kaveri" },
        }),
      "FORBIDDEN",
    );
    expectCode(() => run(db, MONITOR, { type: "admin.updateSettings", patch: { graceMinutes: 20 } }), "FORBIDDEN");
    const correctionId = db.corrections[0].id;
    expectCode(() => run(db, MONITOR, { type: "correction.review", correctionId, approve: true }), "FORBIDDEN");
    expectCode(() => run(db, MONITOR, { type: "admin.updateInstitution", patch: { name: "Hacked" } }), "FORBIDDEN");
  });
});

describe("canteen module commands (MON-02)", () => {
  it("student order snapshots menu prices, computes totals server-side and derives hostel", () => {
    const db0 = fresh();
    const db = run(db0, STUDENT, {
      type: "canteen.placeOrder",
      input: { items: [{ menuItemId: "menu-2", quantity: 2 }, { menuItemId: "menu-9", quantity: 3 }], note: "No onion" },
    });
    expect(db.canteenOrders).toHaveLength(db0.canteenOrders.length + 1);
    const placed = db.canteenOrders.at(-1)!;
    expect(placed.code).toBe("CQ-1005");
    expect(placed.orderedBy).toBe(STUDENT);
    expect(placed.hostelId).toBe("h-kaveri");
    expect(placed.status).toBe("placed");
    expect(placed.total).toBe(45 * 2 + 12 * 3);
    expect(placed.lines).toEqual([
      { menuItemId: "menu-2", name: "Masala Dosa", price: 45, quantity: 2 },
      { menuItemId: "menu-9", name: "Masala Chai", price: 12, quantity: 3 },
    ]);
    expect(placed.note).toBe("No onion");
    expect(placed.statusUpdatedBy).toBeNull();
    expect(db.auditLogs.at(-1)).toMatchObject({ action: "canteen.order.place", entityId: placed.id, actorProfileId: STUDENT });

    // Non-student actors get no hostel
    const byMonitor = run(db, MONITOR, {
      type: "canteen.placeOrder",
      input: { items: [{ menuItemId: "menu-7", quantity: 1 }], note: "" },
    }).canteenOrders.at(-1)!;
    expect(byMonitor.hostelId).toBeNull();
    expect(byMonitor.code).toBe("CQ-1006");
  });

  it("rejects unavailable, unknown, duplicate and out-of-range order lines", () => {
    const db = fresh();
    expectCode(
      () => run(db, STUDENT, { type: "canteen.placeOrder", input: { items: [{ menuItemId: "menu-12", quantity: 1 }], note: "" } }),
      "VALIDATION",
    );
    expectCode(
      () => run(db, STUDENT, { type: "canteen.placeOrder", input: { items: [{ menuItemId: "menu-missing", quantity: 1 }], note: "" } }),
      "VALIDATION",
    );
    expectCode(
      () =>
        run(db, STUDENT, {
          type: "canteen.placeOrder",
          input: { items: [{ menuItemId: "menu-1", quantity: 1 }, { menuItemId: "menu-1", quantity: 2 }], note: "" },
        }),
      "VALIDATION",
    );
    expectCode(
      () => run(db, STUDENT, { type: "canteen.placeOrder", input: { items: [], note: "" } }),
      "VALIDATION",
    );
    expectCode(
      () => run(db, STUDENT, { type: "canteen.placeOrder", input: { items: [{ menuItemId: "menu-1", quantity: 21 }], note: "" } }),
      "VALIDATION",
    );
    expectCode(
      () => run(db, STUDENT, { type: "canteen.placeOrder", input: { items: [{ menuItemId: "menu-1", quantity: 1 }], note: "x".repeat(301) } }),
      "VALIDATION",
    );
    // no actor
    expectCode(
      () => run(db, null, { type: "canteen.placeOrder", input: { items: [{ menuItemId: "menu-1", quantity: 1 }], note: "" } }),
      "NOT_AUTHENTICATED",
    );
  });

  it("advances orders strictly in sequence for managers only and audits transitions", () => {
    let db = fresh();
    expect(order(db, "ord-1").status).toBe("placed");
    // Students cannot advance orders, not even their own; other students cannot cancel them.
    expectCode(() => run(db, OTHER_STUDENT, { type: "canteen.updateOrderStatus", orderId: "ord-1", status: "cancelled" }), "FORBIDDEN");
    expectCode(() => run(db, STUDENT, { type: "canteen.updateOrderStatus", orderId: "ord-1", status: "preparing" }), "FORBIDDEN");
    // Cannot skip a step.
    expectCode(() => run(db, MONITOR, { type: "canteen.updateOrderStatus", orderId: "ord-1", status: "ready" }), "INVALID_TRANSITION");
    db = run(db, MONITOR, { type: "canteen.updateOrderStatus", orderId: "ord-1", status: "preparing" }, NEXT);
    expect(order(db, "ord-1").status).toBe("preparing");
    expect(order(db, "ord-1").statusUpdatedBy).toBe(MONITOR);
    expect(order(db, "ord-1").updatedAt).toBe(NEXT.toISOString());
    db = run(db, MONITOR, { type: "canteen.updateOrderStatus", orderId: "ord-1", status: "ready" });
    db = run(db, OWNER, { type: "canteen.updateOrderStatus", orderId: "ord-1", status: "completed" });
    expect(order(db, "ord-1").status).toBe("completed");
    expect(db.auditLogs.at(-1)).toMatchObject({
      action: "canteen.order_status",
      entityId: "ord-1",
      actorProfileId: OWNER,
      metadata: { from: "ready", to: "completed" },
    });
    // Terminal states reject further updates/cancellation.
    expectCode(() => run(db, MONITOR, { type: "canteen.updateOrderStatus", orderId: "ord-1", status: "cancelled" }), "INVALID_TRANSITION");
    expectCode(() => run(db, MONITOR, { type: "canteen.updateOrderStatus", orderId: "ord-1", status: "preparing" }), "INVALID_TRANSITION");
    // Warden cannot manage orders.
    expectCode(() => run(db, WARDEN, { type: "canteen.updateOrderStatus", orderId: "ord-2", status: "ready" }), "FORBIDDEN");
    expectCode(() => run(db, MONITOR, { type: "canteen.updateOrderStatus", orderId: "ord-missing", status: "ready" }), "NOT_FOUND");
  });

  it("lets order owners or managers cancel non-terminal orders only", () => {
    const db0 = fresh();
    // Owner of ord-1 (p-stu-001) cancels own placed order.
    let db = run(db0, STUDENT, { type: "canteen.updateOrderStatus", orderId: "ord-1", status: "cancelled" });
    expect(order(db, "ord-1").status).toBe("cancelled");
    // Another student cannot cancel someone else's order.
    expectCode(() => run(db, STUDENT, { type: "canteen.updateOrderStatus", orderId: "ord-2", status: "cancelled" }), "FORBIDDEN");
    // Owner of ord-2 (p-stu-002) can cancel own preparing order.
    db = run(db, OTHER_STUDENT, { type: "canteen.updateOrderStatus", orderId: "ord-2", status: "cancelled" });
    expect(order(db, "ord-2").status).toBe("cancelled");
    // Manager can cancel any active order.
    db = run(db, MONITOR, { type: "canteen.updateOrderStatus", orderId: "ord-3", status: "cancelled" });
    expect(order(db, "ord-3").status).toBe("cancelled");
    // Completed order can never be cancelled, even by the manager.
    expectCode(() => run(db, MONITOR, { type: "canteen.updateOrderStatus", orderId: "ord-4", status: "cancelled" }), "INVALID_TRANSITION");
  });

  it("manager edits menu (create/update/availability); non-managers are rejected", () => {
    let db = fresh();
    db = run(db, MONITOR, {
      type: "canteen.saveMenuItem",
      input: { name: "Paneer Wrap", category: "snacks", price: 60, vegetarian: true },
    });
    const created = db.canteenMenu.at(-1)!;
    expect(created.name).toBe("Paneer Wrap");
    expect(created.price).toBe(60);
    expect(created.available).toBe(true);
    expect(db.auditLogs.at(-1)).toMatchObject({ action: "canteen.menu.create", entityId: created.id, actorProfileId: MONITOR });

    db = run(db, OWNER, {
      type: "canteen.saveMenuItem",
      input: { menuItemId: created.id, name: "Paneer Tikka Wrap", category: "meals", price: 75, vegetarian: true },
    });
    const updated = db.canteenMenu.find((m) => m.id === created.id)!;
    expect(updated.name).toBe("Paneer Tikka Wrap");
    expect(updated.category).toBe("meals");
    expect(updated.price).toBe(75);
    expect(db.auditLogs.at(-1)).toMatchObject({ action: "canteen.menu.update", entityId: created.id });

    db = run(db, MONITOR, { type: "canteen.setMenuItemAvailability", menuItemId: "menu-12", available: true });
    expect(db.canteenMenu.find((m) => m.id === "menu-12")!.available).toBe(true);
    expect(db.auditLogs.at(-1)).toMatchObject({ action: "canteen.menu.availability", entityId: "menu-12" });

    // unavailable items can now be ordered
    const afterEnable = run(db, STUDENT, {
      type: "canteen.placeOrder",
      input: { items: [{ menuItemId: "menu-12", quantity: 1 }], note: "" },
    });
    expect(afterEnable.canteenOrders.at(-1)!.total).toBe(45);

    // Validation: price bounds, missing item
    expectCode(
      () => run(db, MONITOR, { type: "canteen.saveMenuItem", input: { name: "Free Water", category: "beverages", price: 0, vegetarian: true } }),
      "VALIDATION",
    );
    expectCode(
      () =>
        run(db, MONITOR, {
          type: "canteen.saveMenuItem",
          input: { menuItemId: "menu-missing", name: "Ghost Item", category: "snacks", price: 10, vegetarian: true },
        }),
      "NOT_FOUND",
    );
    expectCode(() => run(db, MONITOR, { type: "canteen.setMenuItemAvailability", menuItemId: "menu-missing", available: false }), "NOT_FOUND");
    for (const actor of [WARDEN, STUDENT]) {
      expectCode(
        () =>
          run(db, actor, {
            type: "canteen.saveMenuItem",
            input: { name: "Nope", category: "snacks", price: 10, vegetarian: true },
          }),
        "FORBIDDEN",
      );
      expectCode(() => run(db, actor, { type: "canteen.setMenuItemAvailability", menuItemId: "menu-1", available: false }), "FORBIDDEN");
    }
  });
});

describe("print / xerox module commands (MON-03)", () => {
  it("submits print jobs with server-computed unit price and total", () => {
    const db0 = fresh();
    let db = run(db0, STUDENT, {
      type: "print.submitJob",
      input: { fileName: "os-unit3.pdf", pages: 15, copies: 2, colorMode: "bw", sides: "double", notes: "Staple" },
    });
    const bw = db.printJobs.at(-1)!;
    expect(bw.code).toBe("PR-1005");
    expect(bw.submittedBy).toBe(STUDENT);
    expect(bw.hostelId).toBe("h-kaveri");
    expect(bw.unitPrice).toBe(2);
    expect(bw.total).toBe(15 * 2 * 2);
    expect(bw.status).toBe("submitted");
    expect(bw.notes).toBe("Staple");
    expect(db.auditLogs.at(-1)).toMatchObject({ action: "print.job.submit", entityId: bw.id, actorProfileId: STUDENT });

    db = run(db, MONITOR, {
      type: "print.submitJob",
      input: { fileName: "poster.pdf", pages: 4, copies: 1, colorMode: "color", sides: "single", notes: "" },
    });
    const color = db.printJobs.at(-1)!;
    expect(color.code).toBe("PR-1006");
    expect(color.unitPrice).toBe(10);
    expect(color.total).toBe(40);
    expect(color.hostelId).toBeNull();
  });

  it("validates print job inputs", () => {
    const db = fresh();
    const base = { fileName: "notes.pdf", pages: 10, copies: 1, colorMode: "bw" as const, sides: "single" as const, notes: "" };
    expectCode(() => run(db, STUDENT, { type: "print.submitJob", input: { ...base, fileName: "a" } }), "VALIDATION");
    expectCode(() => run(db, STUDENT, { type: "print.submitJob", input: { ...base, pages: 0 } }), "VALIDATION");
    expectCode(() => run(db, STUDENT, { type: "print.submitJob", input: { ...base, pages: 501 } }), "VALIDATION");
    expectCode(() => run(db, STUDENT, { type: "print.submitJob", input: { ...base, copies: 0 } }), "VALIDATION");
    expectCode(() => run(db, STUDENT, { type: "print.submitJob", input: { ...base, copies: 51 } }), "VALIDATION");
    expectCode(
      () => run(db, STUDENT, { type: "print.submitJob", input: { ...base, colorMode: "sepia" } } as unknown as Command),
      "VALIDATION",
    );
    expectCode(
      () => run(db, STUDENT, { type: "print.submitJob", input: { ...base, sides: "triple" } } as unknown as Command),
      "VALIDATION",
    );
    expectCode(() => run(db, STUDENT, { type: "print.submitJob", input: { ...base, notes: "x".repeat(301) } }), "VALIDATION");
    expectCode(() => run(db, null, { type: "print.submitJob", input: base }), "NOT_AUTHENTICATED");
  });

  it("advances print jobs strictly in sequence for managers only", () => {
    let db = fresh();
    expect(job(db, "job-1").status).toBe("submitted");
    expectCode(() => run(db, STUDENT, { type: "print.updateJobStatus", jobId: "job-1", status: "printing" }), "FORBIDDEN");
    expectCode(() => run(db, OTHER_STUDENT, { type: "print.updateJobStatus", jobId: "job-1", status: "cancelled" }), "FORBIDDEN");
    expectCode(() => run(db, MONITOR, { type: "print.updateJobStatus", jobId: "job-1", status: "ready" }), "INVALID_TRANSITION");
    db = run(db, MONITOR, { type: "print.updateJobStatus", jobId: "job-1", status: "printing" }, NEXT);
    expect(job(db, "job-1").status).toBe("printing");
    expect(job(db, "job-1").statusUpdatedBy).toBe(MONITOR);
    db = run(db, OWNER, { type: "print.updateJobStatus", jobId: "job-1", status: "ready" });
    db = run(db, MONITOR, { type: "print.updateJobStatus", jobId: "job-1", status: "collected" });
    expect(job(db, "job-1").status).toBe("collected");
    expect(db.auditLogs.at(-1)).toMatchObject({
      action: "print.job.status",
      entityId: "job-1",
      metadata: { from: "ready", to: "collected" },
    });
    expectCode(() => run(db, MONITOR, { type: "print.updateJobStatus", jobId: "job-1", status: "cancelled" }), "INVALID_TRANSITION");
    expectCode(() => run(db, WARDEN, { type: "print.updateJobStatus", jobId: "job-2", status: "ready" }), "FORBIDDEN");
    expectCode(() => run(db, MONITOR, { type: "print.updateJobStatus", jobId: "job-missing", status: "ready" }), "NOT_FOUND");
  });

  it("lets job owners or managers cancel non-terminal jobs only", () => {
    const db0 = fresh();
    let db = run(db0, STUDENT, { type: "print.updateJobStatus", jobId: "job-1", status: "cancelled" });
    expect(job(db, "job-1").status).toBe("cancelled");
    expect(db.auditLogs.at(-1)).toMatchObject({ action: "print.job.status", metadata: { from: "submitted", to: "cancelled" } });
    expectCode(() => run(db, STUDENT, { type: "print.updateJobStatus", jobId: "job-2", status: "cancelled" }), "FORBIDDEN");
    db = run(db, OTHER_STUDENT, { type: "print.updateJobStatus", jobId: "job-2", status: "cancelled" });
    expect(job(db, "job-2").status).toBe("cancelled");
    db = run(db, OWNER, { type: "print.updateJobStatus", jobId: "job-3", status: "cancelled" });
    expect(job(db, "job-3").status).toBe("cancelled");
    expectCode(() => run(db, MONITOR, { type: "print.updateJobStatus", jobId: "job-4", status: "cancelled" }), "INVALID_TRANSITION");
  });
});
