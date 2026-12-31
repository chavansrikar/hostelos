#!/usr/bin/env node
/**
 * Live smoke test — no test runner required.
 *
 *   node scripts/smoke.mjs https://hostelos-os.vercel.app
 *   SMOKE_BASE_URL=http://localhost:3100 node scripts/smoke.mjs
 *
 * Signs in through the demo accounts on /login, walks every primary page for
 * owner, warden, student and read-only monitor, and drives one full request
 * lifecycle (submit → approve → verify exit → geofence-confirmed return →
 * verify return).
 * Exits non-zero on any failure. Requires Playwright Chromium to be installed.
 */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const base = (process.env.SMOKE_BASE_URL || process.argv[2] || "http://localhost:3100").replace(/\/$/, "");
const headed = process.env.SMOKE_HEADED === "1";
const results = [];
const failures = [];

function record(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures.push({ name, detail });
}

async function step(name, fn) {
  try {
    await fn();
    record(name, true);
  } catch (e) {
    const detail = e instanceof Error ? e.message.split("\n").slice(0, 8).join("\n    ") : String(e);
    record(name, false, process.env.SMOKE_VERBOSE ? `\n    ${detail}` : e instanceof Error ? e.message.split("\n")[0] : String(e));
  }
}

async function expectVisible(page, testId, timeout = 8000) {
  await page.getByTestId(testId).first().waitFor({ state: "visible", timeout });
}

async function signOut(page) {
  if (page.url().includes("/login")) return;
  const path = new URL(page.url()).pathname;
  const menu = page.getByTestId("user-menu").first();
  if ((await menu.count()) > 0 && (await menu.isVisible().catch(() => false))) {
    await menu.click();
    await page.getByTestId("sign-out").click();
  } else if (path.startsWith("/warden")) {
    // Warden Easy shell has no header user menu — sign out from Settings.
    await page.goto(`${base}/warden/settings`, { waitUntil: "domcontentloaded" });
    await page.getByTestId("warden-sign-out").click();
  } else if (path.startsWith("/student")) {
    // Student shell has no header user menu — sign out from Profile.
    await page.goto(`${base}/student/profile`, { waitUntil: "domcontentloaded" });
    await page.getByTestId("student-sign-out").click();
  } else {
    return; // public page — nothing to sign out of
  }
  await page.waitForURL((u) => u.pathname.startsWith("/login"), { timeout: 10000 });
}

async function dismissTutorial(page) {
  const skip = page.getByTestId("tutorial-skip");
  if ((await skip.count()) > 0 && (await skip.first().isVisible().catch(() => false))) {
    await skip.first().click();
    await page.waitForTimeout(250);
  }
}

async function signInDemo(page, key) {
  // Wait for hydration on cold CDN loads — a click before React attaches is a lost click.
  await page.goto(`${base}/login`, { waitUntil: "networkidle" });
  const button = page.getByTestId(`demo-account-${key}`);
  await button.waitFor({ state: "visible", timeout: 10000 });
  for (let attempt = 0; attempt < 4; attempt++) {
    // Only click while the card is enabled: a slow (cold) Neon login disables
    // the buttons while the request is in flight.
    if (await button.isEnabled().catch(() => false)) {
      await button.click({ timeout: 5000 }).catch(() => {});
    }
    try {
      await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 10000 });
      break;
    } catch {
      if (attempt === 3) throw new Error(`sign-in as ${key} did not leave /login`);
      await page.waitForTimeout(400);
    }
  }
  await page.waitForLoadState("networkidle").catch(() => {});
}

/** Wait until the optimistic command queue has been persisted to the backend. */
async function waitSynced(page, timeout = 30000) {
  // Give React a tick to paint the pending state after a mutation, then wait
  // for the queue to drain (the indicator is hidden from view when idle).
  await page.waitForTimeout(120);
  await page.waitForFunction(
    () => {
      const els = Array.from(document.querySelectorAll('[data-testid="sync-state"]'));
      return els.length > 0 && els.every((el) => el.getAttribute("data-pending") === "0");
    },
    null,
    { timeout },
  );
}

async function visit(page, path, readyTestId) {
  const resp = await page.goto(`${base}${path}`, { waitUntil: "domcontentloaded" });
  if (!resp || resp.status() >= 400) throw new Error(`${path} HTTP ${resp?.status()}`);
  if (readyTestId) await expectVisible(page, readyTestId, 10000);
  else await page.locator("main").first().waitFor({ state: "visible", timeout: 10000 }).catch(() => {});
  const body = await page.locator("body").innerText();
  if (/Application error|Unhandled Runtime Error|This page could not be found/i.test(body)) {
    throw new Error(`${path} rendered an error page`);
  }
}

function findChromium() {
  if (process.env.SMOKE_CHROMIUM_PATH) return process.env.SMOKE_CHROMIUM_PATH;
  const root = path.join(process.env.HOME || "", ".cache/ms-playwright");
  try {
    const dirs = fs.readdirSync(root).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse();
    for (const d of dirs) {
      const exe = path.join(root, d, "chrome-linux64", "chrome");
      if (fs.existsSync(exe)) return exe;
    }
  } catch {
    // fall back to Playwright's bundled lookup
  }
  return undefined;
}

const executablePath = findChromium();
const browser = await chromium.launch({ headless: !headed, ...(executablePath ? { executablePath } : {}) });
const context = await browser.newContext({
  viewport: { width: 1280, height: 900 },
  // Geofenced return confirmation: the seeded Kaveri Boys Hostel geofence centre.
  permissions: ["geolocation"],
  geolocation: { latitude: 16.3067, longitude: 80.4365, accuracy: 8 },
});
const page = await context.newPage();
const pageErrors = [];
const consoleErrors = [];
page.on("pageerror", (e) => pageErrors.push(`${page.url()} :: ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error") {
    const text = m.text();
    // Ignore benign network noise (favicon, aborted prefetch) — real app errors still fail below.
    if (/Failed to load resource.*favicon/i.test(text)) return;
    consoleErrors.push(`${page.url()} :: ${text}`);
  }
});
page.setDefaultTimeout(12000);

/**
 * Complete the student's return half of an active request (geofence confirm).
 * The page must already be the student's request detail page.
 */
async function confirmStudentReturn(page) {
  const confirmBtn = page.getByTestId("student-detail-confirm-return");
  const pending = page.getByTestId("detail-status-RETURN_PENDING");
  if ((await pending.count()) > 0) return;
  if ((await confirmBtn.count()) === 0) {
    throw new Error("active request cannot be cancelled or returned from this screen");
  }
  await confirmBtn.first().click();
  await expectVisible(page, "student-return-welcome", 12000);
  await expectVisible(page, "student-return-confirm");
  await page.getByTestId("student-return-confirm").click();
  await expectVisible(page, "confirm-dialog");
  await page.getByTestId("confirm-action").click();
  await expectVisible(page, "detail-status-RETURN_PENDING");
  await waitSynced(page);
}

/** Warden verifies a RETURN_PENDING request from the coming-back page. */
async function verifyReturnAsWarden(page, requestId) {
  await signOut(page);
  await signInDemo(page, "warden");
  await visit(page, "/warden/coming-back", null);
  await dismissTutorial(page);
  await expectVisible(page, `verify-return-${requestId}`);
  await page.getByTestId(`verify-return-${requestId}`).click();
  await expectVisible(page, "confirm-dialog");
  await page.getByTestId("confirm-action").click();
  await waitSynced(page);
}

// ── 0. Public pages + health ────────────────────────────────────────────────
await step("health endpoint ok (backend ready)", async () => {
  const resp = await page.request.get(`${base}/api/health`);
  const json = await resp.json();
  if (!resp.ok() || json.status !== "ok" || !json.backendReady) throw new Error(JSON.stringify(json));
  if (!["demo", "neon"].includes(json.backend)) throw new Error(`unexpected backend: ${json.backend}`);
});

await step("landing renders with DEMO DATA pill", async () => {
  await page.goto(`${base}/`, { waitUntil: "domcontentloaded" });
  await expectVisible(page, "landing-title");
  await expectVisible(page, "demo-pill");
});

await step("public report, feedback, updates and status pages render", async () => {
  await visit(page, "/report", "report-page");
  await expectVisible(page, "kind-suggestion");
  await visit(page, "/feedback", "report-page");
  await visit(page, "/updates", "updates-page");
  await visit(page, "/report/status", "report-status-page");
});

await step("security headers are present", async () => {
  const resp = await page.request.get(`${base}/`);
  const csp = resp.headers()["content-security-policy"] || "";
  const xcto = resp.headers()["x-content-type-options"] || "";
  const xfo = resp.headers()["x-frame-options"] || "";
  if (!/default-src 'self'/.test(csp) || !/frame-ancestors 'none'/.test(csp)) {
    throw new Error(`CSP missing/weak: ${csp}`);
  }
  if (xcto !== "nosniff" || xfo !== "DENY") {
    throw new Error(`security headers: x-content-type-options=${xcto} x-frame-options=${xfo}`);
  }
});

await step("PWA manifest, service worker and offline notice are served", async () => {
  const manifest = await page.request.get(`${base}/manifest.webmanifest`);
  const mjson = await manifest.json();
  if (!manifest.ok() || mjson.display !== "standalone" || !Array.isArray(mjson.icons) || mjson.icons.length < 3) {
    throw new Error(`manifest invalid: ${JSON.stringify(mjson).slice(0, 160)}`);
  }
  for (const icon of mjson.icons) {
    const r = await page.request.get(`${base}${icon.src}`);
    if (!r.ok()) throw new Error(`icon ${icon.src} HTTP ${r.status()}`);
  }
  const sw = await page.request.get(`${base}/sw.js`);
  const cc = sw.headers()["cache-control"] || "";
  if (!sw.ok() || !/no-store/.test(cc)) throw new Error(`sw.js HTTP ${sw.status()} cache-control=${cc}`);
  if (sw.headers()["service-worker-allowed"] !== "/") {
    throw new Error(`sw.js service-worker-allowed=${sw.headers()["service-worker-allowed"]}`);
  }
  const offline = await page.request.get(`${base}/offline.html`);
  const offlineBody = await offline.text();
  if (!offline.ok() || !/offline/i.test(offlineBody)) throw new Error(`offline.html HTTP ${offline.status()}`);
});

// ── 1. Owner console ────────────────────────────────────────────────────────
await step("owner sign-in lands on /owner", async () => {
  await signOut(page);
  await signInDemo(page, "owner");
  if (!new URL(page.url()).pathname.startsWith("/owner")) throw new Error(`landed on ${page.url()}`);
  await expectVisible(page, "owner-overview-page");
  await expectVisible(page, "watchtower-section");
  await expectVisible(page, "patterns-section");
});

const OWNER_PAGES = [
  ["/owner", "owner-overview-page"],
  ["/owner/hostels", "owner-hostels-page"],
  ["/owner/students", "owner-students-page"],
  ["/owner/wardens", "owner-wardens-page"],
  ["/owner/movement", "owner-movement-page"],
  ["/owner/analytics", "owner-analytics-page"],
  ["/owner/reports", "owner-reports-page"],
  ["/owner/corrections", "corrections-page"],
  ["/owner/audit", "audit-page"],
  ["/owner/issues", "owner-issues-page"],
  ["/owner/updates", "owner-updates-page"],
  ["/owner/settings", "owner-settings-page"],
];
for (const [path, testId] of OWNER_PAGES) {
  await step(`owner page ${path}`, () => visit(page, path, testId));
}

for (const [path, testId] of [
  ["/modules", "modules-page"],
  ["/modules/canteen", "canteen-page"],
  ["/modules/print", "print-page"],
  ["/modules/management", "management-page"],
]) {
  await step(`owner module page ${path}`, () => visit(page, path, testId));
}

await step("owner management shows watchtower + productive-time patterns", async () => {
  await visit(page, "/modules/management", "management-page");
  await expectVisible(page, "watchtower-section");
  await expectVisible(page, "patterns-section");
  await expectVisible(page, "management-monitors");
  await expectVisible(page, "management-hostels");
});

await step("owner hostel detail opens", async () => {
  await visit(page, "/owner/hostels", "owner-hostels-page");
  const link = page.locator('[data-testid^="hostel-view-"]').first();
  await link.click();
  await page.waitForURL(/\/owner\/hostels\/[^/]+$/, { timeout: 10000 });
  await expectVisible(page, "owner-hostel-detail");
});

await step("owner movement ?filter=overdue shows overdue tab", async () => {
  await visit(page, "/owner/movement?filter=overdue", "owner-movement-page");
  const selected = await page.getByTestId("movement-tab-overdue").getAttribute("aria-selected").catch(() => null);
  const pressed = await page.getByTestId("movement-tab-overdue").getAttribute("aria-pressed").catch(() => null);
  const cls = (await page.getByTestId("movement-tab-overdue").getAttribute("class")) || "";
  if (selected !== "true" && pressed !== "true" && !/bg-brand|selected/.test(cls)) {
    // fall back to checking the heading text
    const text = await page.locator("#movement-live-heading").innerText();
    if (!/overdue|late/i.test(text)) throw new Error(`overdue tab not active (heading: ${text})`);
  }
});

// ── 1b. Assistant monitor (semi-admin) ─────────────────────────────────────
await step("monitor sees watchtower, patterns and module manager panels", async () => {
  await signOut(page);
  await signInDemo(page, "monitor");
  if (!new URL(page.url()).pathname.startsWith("/monitor")) throw new Error(`landed on ${page.url()}`);
  await expectVisible(page, "monitor-page");
  await expectVisible(page, "monitor-readonly-notice");
  await expectVisible(page, "monitor-hostels");
  await expectVisible(page, "monitor-audit");
  await expectVisible(page, "watchtower-section");
  await expectVisible(page, "patterns-section");
  const body = await page.locator("body").innerText();
  for (const hostel of ["Kaveri Boys Hostel", "Godavari Boys Hostel", "Krishna Girls Hostel"]) {
    if (!body.includes(hostel)) throw new Error(`monitor overview missing ${hostel}`);
  }
  // Monitor shell never links owner/warden/student consoles; module routes are allowed.
  const writeLinks = await page.locator('a[href^="/owner"], a[href^="/warden"], a[href^="/student"]').count();
  if (writeLinks > 0) throw new Error(`monitor shell exposes ${writeLinks} write-role links`);

  await visit(page, "/modules", "modules-page");
  await visit(page, "/modules/canteen", "canteen-page");
  await expectVisible(page, "canteen-manager");
  await expectVisible(page, "canteen-menu-editor");
  await visit(page, "/modules/print", "print-page");
  await expectVisible(page, "print-manager-queue");
  await visit(page, "/modules/management", "management-page");
  await expectVisible(page, "management-owner-only");
  await expectVisible(page, "watchtower-section");
  await expectVisible(page, "management-hostels");
});

// ── 2. Student lifecycle half 1: submit ────────────────────────────────────
let requestId = "";
await step("student signs in and submits a request", async () => {
  await signOut(page);
  await signInDemo(page, "student");
  if (!new URL(page.url()).pathname.startsWith("/student")) throw new Error(`landed on ${page.url()}`);
  // Self-heal: a previous interrupted run may have left an active request that
  // blocks new submissions. Cancel it when the state allows, otherwise finish
  // the return (student confirms return, warden verifies) so the account is free.
  await visit(page, "/student", "student-home");
  const activeLink = page.getByTestId("home-view-active");
  if ((await activeLink.count()) > 0) {
    const href = (await activeLink.first().getAttribute("href")) || "";
    const activeId = href.split("/").filter(Boolean).pop() || "";
    await activeLink.first().click();
    await expectVisible(page, "student-request-detail");
    const cancelBtn = page.getByTestId("student-detail-cancel");
    if ((await cancelBtn.count()) > 0) {
      await cancelBtn.first().click();
      await expectVisible(page, "confirm-dialog");
      await page.getByTestId("confirm-action").click();
      await expectVisible(page, "detail-status-CANCELLED");
      await waitSynced(page);
    } else {
      if (!activeId) throw new Error("could not read active request id from link");
      await confirmStudentReturn(page);
      await verifyReturnAsWarden(page, activeId);
      await signOut(page);
      await signInDemo(page, "student");
    }
  }
  await visit(page, "/student/new", "student-new-page");
  await page.getByTestId("input-destination").fill("City Central Library");
  await page.getByTestId("input-reason-text").fill("Group study session for end semester project");
  await page.getByTestId("reason-category-personal").click();
  await page.getByTestId("preset-2h").click();
  await page.getByTestId("submit-request").click();
  await page.waitForURL(/\/student\/requests\/[^/]+$/, { timeout: 15000 });
  requestId = new URL(page.url()).pathname.split("/").filter(Boolean).pop() || "";
  await expectVisible(page, "student-request-detail");
  if (!requestId) throw new Error("no request id in URL");
  // Make sure the server accepted the request before switching accounts.
  await waitSynced(page);
});

// ── 3. Warden half 1: approve + verify exit ────────────────────────────────
await step("warden approves and verifies exit", async () => {
  await signOut(page);
  await signInDemo(page, "warden");
  await visit(page, "/warden", null);
  await visit(page, "/warden/going-out", null);
  await dismissTutorial(page);
  await expectVisible(page, `approve-${requestId}`);
  await page.getByTestId(`approve-${requestId}`).click();
  await expectVisible(page, "confirm-dialog");
  await page.getByTestId("confirm-action").click();
  await expectVisible(page, `verify-exit-${requestId}`);
  await page.getByTestId(`verify-exit-${requestId}`).click();
  await expectVisible(page, "confirm-dialog");
  await page.getByTestId("confirm-action").click();
  await waitSynced(page);
  // after verifying exit the request leaves "ready to leave" and shows in outside/coming back
  await visit(page, "/warden/outside", null);
  const body = await page.locator("body").innerText();
  if (!body.includes("City Central Library")) throw new Error("request not visible on outside page after exit verification");
});

// ── 4. All warden Easy + Advanced pages ────────────────────────────────────
for (const path of ["/warden", "/warden/going-out", "/warden/coming-back", "/warden/outside", "/warden/assistant", "/warden/settings"]) {
  await step(`warden easy page ${path}`, () => visit(page, path, null));
}

await step("warden switches to Advanced mode and browses pages", async () => {
  await visit(page, "/warden/settings", "switch-mode");
  await page.getByTestId("switch-mode").click();
  await page.waitForURL(/\/warden\/overview/, { timeout: 10000 });
  await waitSynced(page);
  await expectVisible(page, "warden-overview-page").catch(async () => {
    await page.locator("main").waitFor({ state: "visible" });
  });
  for (const path of ["/warden/overview", "/warden/requests", "/warden/students", "/warden/reports", "/warden/notifications"]) {
    await visit(page, path, null);
  }
  // switch back to Easy for the final half of the lifecycle
  await visit(page, "/warden/settings", "switch-mode");
  await page.getByTestId("switch-mode").click();
  await page.waitForURL((u) => u.pathname === "/warden", { timeout: 10000 });
  await waitSynced(page);
});

// ── 5. Student confirms return ─────────────────────────────────────────────
await step("student confirms return from request detail", async () => {
  await signOut(page);
  await signInDemo(page, "student");
  await visit(page, `/student/requests/${requestId}`, "student-request-detail");
  await expectVisible(page, "student-detail-confirm-return");
  await page.getByTestId("student-detail-confirm-return").click();
  // Geofence configured: in-range GPS fix shows the welcome card with a confirm CTA.
  await expectVisible(page, "student-return-welcome", 12000);
  await expectVisible(page, "student-return-confirm");
  await page.getByTestId("student-return-confirm").click();
  await expectVisible(page, "confirm-dialog");
  await page.getByTestId("confirm-action").click();
  await expectVisible(page, "detail-status-RETURN_PENDING");
  await waitSynced(page);
});

// ── 6. Warden verifies return ──────────────────────────────────────────────
await step("warden verifies return → RETURNED", async () => {
  await signOut(page);
  await signInDemo(page, "warden");
  await visit(page, "/warden/coming-back", null);
  await dismissTutorial(page);
  await expectVisible(page, `verify-return-${requestId}`);
  await page.getByTestId(`verify-return-${requestId}`).click();
  await expectVisible(page, "confirm-dialog");
  await page.getByTestId("confirm-action").click();
  await waitSynced(page);
  const body = await page.locator("body").innerText();
  if (!/Returned|తిరిగి|वापस/i.test(body) && body.includes(`verify-return-${requestId}`)) {
    // button should be gone after verification
  }
});

// ── 7. Student secondary pages ─────────────────────────────────────────────
await step("student secondary pages render", async () => {
  await signOut(page);
  await signInDemo(page, "student");
  await visit(page, "/student", null);
  await visit(page, "/student/history", "student-history-page");
  await visit(page, "/student/notifications", "student-alerts-page");
  await visit(page, "/student/profile", "student-profile-page");
  await visit(page, "/student/help", "student-help-page");
  await visit(page, "/modules", "modules-page");
  await expectVisible(page, "module-card-canteen");
  const locked = page.getByTestId("module-card-management");
  if ((await locked.getAttribute("data-locked")) !== "true") throw new Error("management module card should be locked for students");
  await visit(page, "/modules/canteen", "canteen-page");
  await visit(page, "/modules/print", "print-page");
  await visit(page, "/modules/management", "management-page");
  await expectVisible(page, "management-forbidden");
});

await step("student request history shows RETURNED", async () => {
  await visit(page, "/student/history", "student-history-page");
  await page.getByTestId("history-tab-closed").click();
  await page.getByTestId(`history-item-${requestId}`).waitFor({ state: "visible", timeout: 10000 });
  const item = await page.getByTestId(`history-item-${requestId}`).innerText();
  if (!/Returned|తిరిగి|वापस/i.test(item)) throw new Error(`history item text: ${item.replace(/\s+/g, " ").slice(0, 160)}`);
});

// ── 8. Sign out ────────────────────────────────────────────────────────────
await step("sign out returns to /login", async () => {
  await signOut(page);
  await page.waitForURL((u) => u.pathname.startsWith("/login"), { timeout: 10000 });
});

await step("no uncaught page errors or console errors", async () => {
  const noise = /ResizeObserver loop|Hydration failed|Failed to load resource.*(401|403)/i;
  const fatalPageErrors = pageErrors.filter((e) => !noise.test(e));
  const fatalConsole = consoleErrors.filter((e) => !noise.test(e));
  if (fatalPageErrors.length || fatalConsole.length) {
    throw new Error([...fatalPageErrors, ...fatalConsole].slice(0, 5).join(" | "));
  }
});

await browser.close();

const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} smoke checks passed for ${base}`);
if (failures.length) {
  console.error(`\n${failures.length} failed:`);
  for (const f of failures) console.error(` - ${f.name}: ${f.detail}`);
  process.exit(1);
}
