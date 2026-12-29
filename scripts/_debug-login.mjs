import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
const root = path.join(process.env.HOME || "", ".cache/ms-playwright");
let exe;
for (const d of fs.readdirSync(root).filter(d => /^chromium-\d+$/.test(d)).sort().reverse()) {
  const p = path.join(root, d, "chrome-linux64", "chrome"); if (fs.existsSync(p)) { exe = p; break; }
}
const browser = await chromium.launch({ headless: true, executablePath: exe });
const page = await browser.newPage();
page.on("console", m => console.log("CONSOLE", m.type(), m.text()));
page.on("pageerror", e => console.log("PAGEERROR", e.message));
page.on("request", r => { if (r.url().includes("/api/")) console.log("REQ", r.method(), r.url()); });
page.on("response", r => { if (r.url().includes("/api/")) console.log("RES", r.status(), r.url()); });
page.on("requestfailed", r => console.log("REQFAIL", r.url(), r.failure()?.errorText));
await page.goto("http://localhost:3100/login", { waitUntil: "networkidle" });
console.log("url after goto:", page.url());
const btn = page.getByTestId("demo-account-owner");
console.log("btn count", await btn.count(), "disabled", await btn.isDisabled());
await btn.click();
for (let i=0;i<10;i++) {
  await page.waitForTimeout(1000);
  console.log(i, "url:", page.url(), "disabled:", await btn.isDisabled().catch(()=> "n/a"), "err:", await page.getByTestId("login-error").innerText().catch(()=> ""));
}
await page.screenshot({ path: "/tmp/opencode/login-debug.png", fullPage: true });
await browser.close();
