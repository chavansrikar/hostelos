import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { gotoReady, loginAsDemo } from "./helpers";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
const TELUGU = /[\u0C00-\u0C7F]/;

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return { scrollWidth: doc.scrollWidth, clientWidth: doc.clientWidth };
  });
  expect(
    overflow.scrollWidth,
    `horizontal overflow: scrollWidth ${overflow.scrollWidth} > viewport ${overflow.clientWidth}`,
  ).toBeLessThanOrEqual(overflow.clientWidth + 1);
}

async function seriousAxe(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  if (serious.length > 0) {
    console.log(
      `[axe modules ${label}]`,
      JSON.stringify(
        serious.map((v) => ({
          id: v.id,
          impact: v.impact,
          help: v.help,
          nodes: v.nodes.slice(0, 3).map((n) => n.target.join(" ")),
        })),
        null,
        2,
      ),
    );
  }
  return serious;
}

test.describe("Unified campus modules — management, canteen, print", () => {
  test("owner sees watchtower + patterns and runs monitor, hostel, warden & staff management", async ({ page }) => {
    await loginAsDemo(page, "owner");
    await expect(page.getByTestId("owner-live-section")).toBeVisible();
    await expect(page.getByTestId("watchtower-section")).toBeVisible();
    await expect(page.getByTestId("patterns-section")).toBeVisible();
    await expect(page.getByTestId("watchtower-kvr")).toHaveAttribute("data-level", /critical|attention|steady/);
    await expect(page.getByTestId("watchtower-note")).toContainText("no student names");
    await expect(page.getByTestId("patterns-disclaimer")).toContainText("never used for surveillance");

    await page.getByTestId("nav-management").click();
    await expect(page).toHaveURL(/\/modules\/management$/);
    await expect(page.getByTestId("management-page")).toBeVisible();
    await expect(page.getByTestId("watchtower-section")).toBeVisible();
    await expect(page.getByTestId("patterns-section")).toBeVisible();

    // Duplicate monitor email is rejected with a visible error (no fake success).
    await page.getByTestId("monitor-name").fill("Duplicate Monitor");
    await page.getByTestId("monitor-email").fill("monitor@hostelos.demo");
    await page.getByTestId("monitor-create").click();
    await expect(page.getByTestId("monitor-error")).toBeVisible();
    await expect(page.locator('[data-testid^="monitor-row-"]').filter({ hasText: "Duplicate Monitor" })).toHaveCount(0);

    // Create a new assistant monitor and toggle status.
    await page.getByTestId("monitor-name").fill("Anita Rao");
    await page.getByTestId("monitor-email").fill("anita.rao@hostelos.demo");
    await page.getByTestId("monitor-phone").fill("+91 90000 12345");
    await page.getByTestId("monitor-create").click();
    const monitorRow = page.locator('[data-testid^="monitor-row-"]').filter({ hasText: "Anita Rao" });
    await expect(monitorRow).toBeVisible();
    await expect(monitorRow).toContainText("Active");
    await monitorRow.locator('[data-testid^="monitor-toggle-"]').click();
    await expect(monitorRow).toContainText("Inactive");
    await monitorRow.locator('[data-testid^="monitor-toggle-"]').click();
    await expect(monitorRow).toContainText("Active");

    // Create a hostel; code is upper-cased.
    await page.getByTestId("mgmt-hostel-name").fill("Ganga Block");
    await page.getByTestId("mgmt-hostel-code").fill("ganga");
    await expect(page.getByTestId("mgmt-hostel-code")).toHaveValue("GANGA");
    await page.getByTestId("mgmt-hostel-type").selectOption("girls");
    await page.getByTestId("mgmt-hostel-capacity").fill("120");
    await page.getByTestId("mgmt-hostel-address").fill("ACE Campus, Ankushapur");
    await page.getByTestId("mgmt-hostel-create").click();

    const card = page.locator('[data-testid^="mgmt-hostel-"]').filter({ hasText: "Ganga Block" }).first();
    await expect(card).toBeVisible();
    await expect(card).toContainText("GANGA");
    await expect(card).toContainText("Girls");
    const cardTestId = await card.getAttribute("data-testid");
    expect(cardTestId).toBeTruthy();
    const hostelId = cardTestId!.replace("mgmt-hostel-", "");

    // Generate a warden (one per click) and assign an existing warden.
    await page.getByTestId(`generate-warden-${hostelId}`).click();
    const wardenList = page.getByTestId(`mgmt-hostel-wardens-${hostelId}`);
    await expect(wardenList.locator('[data-testid^="mgmt-warden-"]')).toHaveCount(1);
    await expect(wardenList).toContainText("W-");
    await page.getByTestId(`assign-warden-select-${hostelId}`).selectOption({ index: 1 });
    await page.getByTestId(`assign-warden-${hostelId}`).click();
    await expect(wardenList.locator('[data-testid^="mgmt-warden-"]')).toHaveCount(2);

    // Generate staff with a chosen role.
    await page.getByTestId(`generate-staff-role-${hostelId}`).selectOption("security");
    await page.getByTestId(`generate-staff-${hostelId}`).click();
    const staffList = page.getByTestId(`mgmt-hostel-staff-${hostelId}`);
    await expect(staffList.locator('[data-testid^="mgmt-staff-"]')).toHaveCount(1);
    await expect(staffList).toContainText("Security");

    // Add staff with an explicit employee ID.
    await page.getByTestId(`add-staff-name-${hostelId}`).fill("Meena Kumari");
    await page.getByTestId(`add-staff-role-${hostelId}`).selectOption("cook");
    await page.getByTestId(`add-staff-employee-${hostelId}`).fill("S-7777");
    await page.getByTestId(`add-staff-${hostelId}`).click();
    await expect(staffList.locator('[data-testid^="mgmt-staff-"]')).toHaveCount(2);
    const meena = staffList.locator('[data-testid^="mgmt-staff-"]').filter({ hasText: "Meena Kumari" });
    await expect(meena).toContainText("Cook");
    await expect(meena).toContainText("S-7777");
    await expect(meena).toContainText("Active");

    // Toggle staff status inactive → active.
    await meena.locator('[data-testid^="staff-toggle-"]').click();
    await expect(meena).toContainText("Inactive");
    await meena.locator('[data-testid^="staff-toggle-"]').click();
    await expect(meena).toContainText("Active");

    // Add staff without an employee ID → auto-generated.
    await page.getByTestId(`add-staff-name-${hostelId}`).fill("Ravi Kumar");
    await page.getByTestId(`add-staff-role-${hostelId}`).selectOption("housekeeping");
    await page.getByTestId(`add-staff-${hostelId}`).click();
    await expect(staffList.locator('[data-testid^="mgmt-staff-"]')).toHaveCount(3);
    const ravi = staffList.locator('[data-testid^="mgmt-staff-"]').filter({ hasText: "Ravi Kumar" });
    await expect(ravi).toContainText(/S-\d{4}/);

    // Move staff from another hostel into the new hostel.
    await page.getByTestId(`assign-staff-select-${hostelId}`).selectOption({ index: 1 });
    await page.getByTestId(`assign-staff-${hostelId}`).click();
    await expect(staffList.locator('[data-testid^="mgmt-staff-"]')).toHaveCount(4);

    // The new hostel appears in the watchtower digest (aggregate card with no student names).
    await expect(page.getByTestId("watchtower-ganga")).toBeVisible();
    await expect(page.getByTestId("watchtower-ganga")).toContainText("Ganga Block");
  });

  test("monitor manages hostels/wardens/staff and module queues, but owner-only monitor controls stay hidden", async ({ page }) => {
    await loginAsDemo(page, "monitor");
    await expect(page.getByTestId("monitor-page")).toBeVisible();
    await expect(page.getByTestId("monitor-readonly-notice")).toBeVisible();
    await expect(page.getByTestId("monitor-hostels")).toBeVisible();
    await expect(page.getByTestId("monitor-requests")).toBeVisible();
    await expect(page.getByTestId("watchtower-section")).toBeVisible();
    await expect(page.getByTestId("patterns-section")).toBeVisible();

    await page.getByTestId("nav-management").click();
    await expect(page).toHaveURL(/\/modules\/management$/);
    await expect(page.getByTestId("management-page")).toBeVisible();
    await expect(page.getByTestId("management-owner-only")).toBeVisible();
    await expect(page.getByTestId("monitor-create")).toHaveCount(0);
    await expect(page.locator('[data-testid^="monitor-toggle-"]')).toHaveCount(0);

    // Monitor can create hostels, generate wardens and manage staff.
    await page.getByTestId("mgmt-hostel-name").fill("Yamuna Annex");
    await page.getByTestId("mgmt-hostel-code").fill("yamuna");
    await expect(page.getByTestId("mgmt-hostel-code")).toHaveValue("YAMUNA");
    await page.getByTestId("mgmt-hostel-create").click();
    const card = page.locator('[data-testid^="mgmt-hostel-"]').filter({ hasText: "Yamuna Annex" }).first();
    await expect(card).toBeVisible();
    const hostelId = (await card.getAttribute("data-testid"))!.replace("mgmt-hostel-", "");

    await page.getByTestId(`generate-warden-${hostelId}`).click();
    await expect(page.getByTestId(`mgmt-hostel-wardens-${hostelId}`)).toContainText("W-");

    await page.getByTestId(`generate-staff-${hostelId}`).click();
    const staffRow = page.getByTestId(`mgmt-hostel-staff-${hostelId}`).locator('[data-testid^="mgmt-staff-"]').first();
    await expect(staffRow).toContainText("Caretaker");
    await staffRow.locator('[data-testid^="staff-toggle-"]').click();
    await expect(staffRow).toContainText("Inactive");
  });

  test("student canteen: menu excludes unavailable items, cart total, order placed and cancelled", async ({ page }) => {
    await loginAsDemo(page, "student");
    await expect(page.getByTestId("home-modules")).toBeVisible();
    await page.getByTestId("home-module-canteen").click();
    await expect(page).toHaveURL(/\/modules\/canteen$/);
    await expect(page.getByTestId("canteen-page")).toBeVisible();
    await expect(page.getByTestId("modules-tab-canteen")).toHaveAttribute("aria-current", "page");
    await expect(page.getByTestId("canteen-manager")).toHaveCount(0);
    await expect(page.getByTestId("canteen-item-menu-12")).toHaveCount(0);

    // Empty cart shows a real validation error.
    await page.getByTestId("canteen-place-order").click();
    await expect(page.getByTestId("canteen-error")).toContainText("Your cart is empty.");

    // Add 2 × Idli (₹30 each) = ₹60.
    await page.getByTestId("canteen-add-menu-1").click();
    await expect(page.getByTestId("canteen-qty-menu-1")).toHaveText("1");
    await page.getByTestId("canteen-qty-plus-menu-1").click();
    await expect(page.getByTestId("canteen-qty-menu-1")).toHaveText("2");
    await expect(page.getByTestId("canteen-cart-total")).toHaveText("₹60");
    await page.getByTestId("canteen-note").fill("Less spicy");
    await page.getByTestId("canteen-place-order").click();

    await expect(page.getByTestId("canteen-order-success")).toContainText("CQ-1005");
    await expect(page.getByTestId("canteen-order-success")).toContainText("60");
    const orderRow = page
      .getByTestId("canteen-my-orders")
      .locator('[data-testid^="canteen-my-order-"]')
      .filter({ hasText: "CQ-1005" });
    await expect(orderRow).toBeVisible();
    await expect(orderRow).toContainText("Placed");
    const orderId = (await orderRow.getAttribute("data-testid"))!.replace("canteen-my-order-", "");

    await orderRow.locator(`[data-testid="canteen-my-cancel-${orderId}"]`).click();
    await expect(orderRow).toContainText("Cancelled");
    await expect(orderRow.getByTestId(`canteen-my-cancel-${orderId}`)).toHaveCount(0);
  });

  test("monitor canteen queue: advance, cancel, add and toggle menu items", async ({ page }) => {
    await loginAsDemo(page, "monitor");
    await page.getByTestId("nav-canteen").click();
    await expect(page).toHaveURL(/\/modules\/canteen$/);
    await expect(page.getByTestId("canteen-manager")).toBeVisible();
    await expect(page.getByTestId("canteen-menu-editor")).toBeVisible();

    // Advance seeded order ord-1 through placed → preparing → ready → completed.
    const live = page.getByTestId("canteen-live-order-ord-1");
    await expect(live).toContainText("Placed");
    await page.getByTestId("canteen-advance-ord-1").click();
    await expect(live).toContainText("Preparing");
    await page.getByTestId("canteen-advance-ord-1").click();
    await expect(live).toContainText("Ready");
    await page.getByTestId("canteen-advance-ord-1").click();
    await expect(live).toHaveCount(0);

    // Cancel another active order.
    await expect(page.getByTestId("canteen-live-order-ord-2")).toBeVisible();
    await page.getByTestId("canteen-cancel-ord-2").click();
    await expect(page.getByTestId("canteen-live-order-ord-2")).toHaveCount(0);

    // Add a menu item and toggle its availability.
    await page.getByTestId("canteen-menu-name").fill("Paneer Roll");
    await page.getByTestId("canteen-menu-category").selectOption("snacks");
    await page.getByTestId("canteen-menu-price").fill("60");
    await page.getByTestId("canteen-menu-save").click();
    const newItem = page
      .locator('[data-testid^="canteen-menu-item-"]')
      .filter({ hasText: "Paneer Roll" });
    await expect(newItem).toBeVisible();
    await newItem.locator('[data-testid^="canteen-toggle-"]').click();
    await expect(newItem).toContainText("Unavailable");
    // Unavailable seed item menu-12 can be re-enabled.
    const unavailable = page.getByTestId("canteen-menu-item-menu-12");
    await expect(unavailable).toContainText("Unavailable");
    await page.getByTestId("canteen-toggle-menu-12").click();
    await expect(unavailable).not.toContainText("Unavailable");
  });

  test("student print: live estimate, validation, submit, cancel; manager queue hidden", async ({ page }) => {
    await loginAsDemo(page, "student");
    await page.getByTestId("home-module-print").click();
    await expect(page).toHaveURL(/\/modules\/print$/);
    await expect(page.getByTestId("print-page")).toBeVisible();
    await expect(page.getByTestId("print-manager-queue")).toHaveCount(0);

    // Empty file name is rejected.
    await page.getByTestId("print-submit").click();
    await expect(page.getByTestId("print-error")).toBeVisible();

    // Colour, 10 pages, 2 copies → ₹10/page → ₹200.
    await page.getByTestId("print-file-name").fill("Lab Record.pdf");
    await page.getByTestId("print-pages").fill("10");
    await page.getByTestId("print-copies").fill("2");
    await page.getByTestId("print-color-mode").selectOption("color");
    await page.getByTestId("print-sides").selectOption("double");
    await page.getByTestId("print-notes").fill("Staple please");
    await expect(page.getByTestId("print-unit-price")).toContainText("₹10");
    await expect(page.getByTestId("print-total")).toHaveText("₹200");
    await page.getByTestId("print-submit").click();

    await expect(page.getByTestId("print-job-success")).toContainText("PR-1005");
    await expect(page.getByTestId("print-job-success")).toContainText("200");
    const jobRow = page
      .getByTestId("print-my-jobs")
      .locator('[data-testid^="print-my-job-"]')
      .filter({ hasText: "PR-1005" });
    await expect(jobRow).toBeVisible();
    await expect(jobRow).toContainText("Lab Record.pdf");
    await expect(jobRow).toContainText("Submitted");
    const jobId = (await jobRow.getAttribute("data-testid"))!.replace("print-my-job-", "");

    await page.getByTestId(`print-my-cancel-${jobId}`).click();
    await expect(jobRow).toContainText("Cancelled");
    await expect(page.getByTestId(`print-my-cancel-${jobId}`)).toHaveCount(0);
  });

  test("monitor print queue advances and cancels jobs", async ({ page }) => {
    await loginAsDemo(page, "monitor");
    await page.getByTestId("nav-print").click();
    await expect(page).toHaveURL(/\/modules\/print$/);
    await expect(page.getByTestId("print-manager-queue")).toBeVisible();

    const job1 = page.getByTestId("print-queue-job-job-1");
    await expect(job1).toContainText("Submitted");
    await page.getByTestId("print-advance-job-1").click();
    await expect(job1).toContainText("Printing");
    await page.getByTestId("print-advance-job-1").click();
    await expect(job1).toContainText("Ready");
    await page.getByTestId("print-advance-job-1").click();
    await expect(job1).toHaveCount(0);

    await expect(page.getByTestId("print-queue-job-job-2")).toBeVisible();
    await page.getByTestId("print-cancel-job-2").click();
    await expect(page.getByTestId("print-queue-job-job-2")).toHaveCount(0);
  });

  test("members: hub locks management, management shows forbidden state, warden & student shortcuts work", async ({ page }) => {
    await loginAsDemo(page, "student");
    await expect(page.getByTestId("home-module-canteen")).toBeVisible();
    await gotoReady(page, "/modules");
    await expect(page.getByTestId("modules-page")).toBeVisible();
    await expect(page.getByTestId("modules-member-note")).toBeVisible();
    await expect(page.getByTestId("module-card-canteen")).toHaveAttribute("href", "/modules/canteen");
    await expect(page.getByTestId("module-card-print")).toHaveAttribute("href", "/modules/print");
    const locked = page.getByTestId("module-card-management");
    await expect(locked).toHaveAttribute("data-locked", "true");
    await expect(locked).toContainText("Owner or monitor access");
    await expect(locked).not.toHaveAttribute("href", /.*/);

    await page.getByTestId("modules-tab-canteen").click();
    await expect(page).toHaveURL(/\/modules\/canteen$/);
    await expect(page.getByTestId("modules-tab-canteen")).toHaveAttribute("aria-current", "page");
    await expect(page.getByTestId("modules-tab-print")).not.toHaveAttribute("aria-current", "page");

    await gotoReady(page, "/modules/management");
    await expect(page.getByTestId("management-page")).toBeVisible();
    await expect(page.getByTestId("management-forbidden")).toBeVisible();
    await expect(page.getByTestId("management-hostels")).toHaveCount(0);
    await expect(page.getByTestId("watchtower-section")).toHaveCount(0);

    await page.getByTestId("modules-back-home").click();
    await expect(page).toHaveURL(/\/student$/);

    // Warden easy home and module tabs.
    await gotoReady(page, "/modules");
    await page.getByTestId("user-menu").click();
    await page.getByTestId("sign-out").click();
    await loginAsDemo(page, "warden");
    await expect(page).toHaveURL(/\/warden$/);
    await expect(page.getByTestId("warden-modules")).toBeVisible();
    await page.getByTestId("warden-module-canteen").click();
    await expect(page).toHaveURL(/\/modules\/canteen$/);
    await expect(page.getByTestId("modules-tab-canteen")).toHaveAttribute("aria-current", "page");
    await expect(page.getByTestId("canteen-manager")).toHaveCount(0);
    await page.getByTestId("modules-tab-hub").click();
    await expect(page).toHaveURL(/\/modules$/);
    await expect(page.getByTestId("module-card-management")).toHaveAttribute("data-locked", "true");
    await page.getByTestId("modules-back-home").click();
    await expect(page).toHaveURL(/\/warden$/);
    await expect(page.getByTestId("warden-module-print")).toBeVisible();
  });

  test("module pages have no serious or critical axe violations", async ({ page }) => {
    test.slow();
    await loginAsDemo(page, "owner");
    for (const [path, testId] of [
      ["/modules", "modules-page"],
      ["/modules/canteen", "canteen-page"],
      ["/modules/print", "print-page"],
      ["/modules/management", "management-page"],
    ] as const) {
      await gotoReady(page, path);
      await expect(page.getByTestId(testId)).toBeVisible();
      const serious = await seriousAxe(page, path);
      expect(serious, `serious/critical axe violations on ${path}`).toEqual([]);
    }

    // Monitor hub and management page (semi-admin shell).
    await page.getByTestId("user-menu").click();
    await page.getByTestId("sign-out").click();
    await loginAsDemo(page, "monitor");
    await expect(page.getByTestId("monitor-page")).toBeVisible();
    for (const [path, testId] of [
      ["/modules", "modules-page"],
      ["/modules/management", "management-page"],
    ] as const) {
      await gotoReady(page, path);
      await expect(page.getByTestId(testId)).toBeVisible();
      const serious = await seriousAxe(page, `monitor ${path}`);
      expect(serious, `serious/critical axe violations on monitor ${path}`).toEqual([]);
    }
  });

  test("module pages localize to Telugu/Hindi and fit 360px without overflow", async ({ page }) => {
    await loginAsDemo(page, "student");
    await page.setViewportSize({ width: 360, height: 740 });
    await gotoReady(page, "/modules/canteen");
    await expect(page.getByTestId("canteen-page")).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await page.getByTestId("language-pill").click();
    await page.getByTestId("lang-option-te").click();
    await expect(page.locator("html")).toHaveAttribute("lang", "te");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(TELUGU);
    for (const path of ["/modules", "/modules/canteen", "/modules/print", "/modules/management", "/student"]) {
      await gotoReady(page, path);
      await expect(page.locator("h1").first()).toBeVisible();
      await expectNoHorizontalOverflow(page);
    }

    await gotoReady(page, "/modules");
    await page.getByTestId("language-pill").click();
    await page.getByTestId("lang-option-hi").click();
    await expect(page.locator("html")).toHaveAttribute("lang", "hi");
    for (const path of ["/modules", "/modules/canteen", "/modules/print"]) {
      await gotoReady(page, path);
      await expect(page.locator("h1").first()).toBeVisible();
      await expectNoHorizontalOverflow(page);
    }

    // Owner management at 360px.
    await gotoReady(page, "/modules");
    await page.getByTestId("user-menu").click();
    await page.getByTestId("sign-out").click();
    await loginAsDemo(page, "owner");
    for (const path of ["/modules", "/modules/canteen", "/modules/print", "/modules/management"]) {
      await gotoReady(page, path);
      await expect(page.locator("h1").first()).toBeVisible();
      await expectNoHorizontalOverflow(page);
    }

    // Warden home and module tabs at 360px.
    await page.getByTestId("user-menu").click();
    await page.getByTestId("sign-out").click();
    await loginAsDemo(page, "warden");
    for (const path of ["/warden", "/modules", "/modules/canteen", "/modules/print"]) {
      await gotoReady(page, path);
      await expect(page.locator("h1").first()).toBeVisible();
      await expectNoHorizontalOverflow(page);
    }
  });
});
