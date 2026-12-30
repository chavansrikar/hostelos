import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

/**
 * Playwright runs against a demo-mode Next.js server (localStorage backend,
 * no database needed) so the E2E suite is hermetic. When E2E_BASE_URL is set
 * (e.g. a deployed preview) the local webServer is skipped.
 */
function findChromium(): string | undefined {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE) return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  const root = path.join(os.homedir(), ".cache", "ms-playwright");
  try {
    const dirs = fs
      .readdirSync(root)
      .filter((entry) => /^chromium-\d+$/.test(entry))
      .sort()
      .reverse();
    for (const dir of dirs) {
      for (const suffix of ["chrome-linux64/chrome", "chrome-linux/chrome"]) {
        const exe = path.join(root, dir, suffix);
        if (fs.existsSync(exe)) return exe;
      }
    }
  } catch {
    // Fall back to Playwright's bundled/default browser resolution.
  }
  return undefined;
}

const baseURL = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3101";
const executablePath = findChromium();
const useRemoteBase = Boolean(process.env.E2E_BASE_URL);

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: process.env.CI ? 1 : undefined,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["github"], ["list"]] : [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    locale: "en-IN",
    ...(executablePath ? { launchOptions: { executablePath } } : {}),
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 800 },
      },
    },
  ],
  webServer: useRemoteBase
    ? undefined
    : {
        command: "npm run dev -- --port 3101 --hostname 127.0.0.1",
        url: `${baseURL}/api/health`,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
        env: {
          NEXT_PUBLIC_DATA_BACKEND: "demo",
          // Lets the PWA spec exercise service worker registration on the dev server.
          NEXT_PUBLIC_PWA_DEV: "1",
        },
      },
});
