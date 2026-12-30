import { expect, test, type Page } from "@playwright/test";
import { gotoReady } from "./helpers";

const CACHE_NAME = "hostelos-pwa-v1";

async function cacheKeys(page: Page): Promise<string[]> {
  return page.evaluate(async (cacheName) => {
    const names = await caches.keys();
    if (!names.includes(cacheName)) return [];
    const cache = await caches.open(cacheName);
    return (await cache.keys()).map((request) => new URL(request.url).pathname);
  }, CACHE_NAME);
}

test.describe("PWA installability & offline resilience", () => {
  test("serves an installable manifest, icons, service worker and offline notice with safe headers", async ({
    request,
  }) => {
    const manifestResponse = await request.get("/manifest.webmanifest");
    expect(manifestResponse.status()).toBe(200);
    const manifest = (await manifestResponse.json()) as {
      display: string;
      start_url: string;
      scope: string;
      icons: { src: string; sizes: string; type: string; purpose?: string }[];
    };
    expect(manifest.display).toBe("standalone");
    expect(manifest.start_url).toBe("/");
    expect(manifest.scope).toBe("/");
    expect(manifest.icons.map((icon) => `${icon.sizes}:${icon.purpose}`)).toEqual(
      expect.arrayContaining(["192x192:any", "512x512:any", "512x512:maskable"]),
    );
    for (const icon of manifest.icons) {
      const response = await request.get(icon.src);
      expect(response.status(), icon.src).toBe(200);
      expect(response.headers()["content-type"]).toContain("image/png");
    }

    const swResponse = await request.get("/sw.js");
    expect(swResponse.status()).toBe(200);
    expect(swResponse.headers()["service-worker-allowed"]).toBe("/");
    expect(swResponse.headers()["cache-control"]).toContain("no-store");
    const swBody = await swResponse.text();
    expect(swBody).toContain("/offline.html");
    expect(swBody).toContain("isApiPath");

    const offline = await request.get("/offline.html");
    expect(offline.status()).toBe(200);
    expect(await offline.text()).toContain('data-testid="offline-page"');

    // The document head links the manifest, icons and mobile web-app metadata.
    const html = await (await request.get("/")).text();
    expect(html).toContain('rel="manifest" href="/manifest.webmanifest"');
    expect(html).toContain("/icons/apple-touch-icon.png");
    expect(html).toContain('rel="apple-touch-icon"');
    expect(html).toContain('name="apple-mobile-web-app-capable" content="yes"');
  });

  test("registers the worker, caches static assets only, falls offline and exposes the install button", async ({
    page,
    context,
  }) => {
    await gotoReady(page, "/");
    await expect(page.getByTestId("landing-title")).toBeVisible();

    // Wait for the service worker to install and activate.
    await expect
      .poll(
        async () =>
          page.evaluate(async () => {
            if (!("serviceWorker" in navigator)) return false;
            const ready = await Promise.race([
              navigator.serviceWorker.ready,
              new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1000)),
            ]);
            return Boolean(ready && ready.active);
          }),
        { timeout: 20_000 },
      )
      .toBe(true);

    await expect.poll(async () => cacheKeys(page), { timeout: 15_000 }).toContain("/offline.html");
    expect((await cacheKeys(page)).some((key) => key.startsWith("/icons/"))).toBe(true);

    // Live API calls are never cached.
    const healthStatus = await page.evaluate(async () => (await fetch("/api/health")).status);
    expect(healthStatus).toBe(200);
    const keysAfterApi = await cacheKeys(page);
    expect(keysAfterApi.some((key) => key.startsWith("/api/"))).toBe(false);

    // After a reload the page is controlled by the worker and its static chunks are cached.
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect
      .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), { timeout: 15_000 })
      .toBe(true);
    await expect
      .poll(async () => (await cacheKeys(page)).some((key) => key.startsWith("/_next/static/")), {
        timeout: 15_000,
      })
      .toBe(true);

    // Navigating while offline falls back to the cached offline notice.
    await context.setOffline(true);
    await page.goto("/report", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("offline-page")).toBeVisible();
    await expect(page.getByText("You’re offline right now")).toBeVisible();
    await context.setOffline(false);

    // Install flow: a deferred beforeinstallprompt event reveals the button and prompt() is called.
    await gotoReady(page, "/");
    await page.evaluate(() => {
      const event = new Event("beforeinstallprompt") as Event & {
        prompt?: () => Promise<void>;
        userChoice?: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
      };
      let resolveChoice: (value: { outcome: "accepted" | "dismissed"; platform: string }) => void = () => {};
      event.prompt = () => {
        (window as unknown as { __installPromptCalled?: boolean }).__installPromptCalled = true;
        return Promise.resolve();
      };
      event.userChoice = new Promise((resolve) => {
        resolveChoice = resolve;
      });
      (window as unknown as { __resolveInstallChoice?: typeof resolveChoice }).__resolveInstallChoice =
        resolveChoice;
      window.dispatchEvent(event);
    });

    const installButton = page.getByTestId("pwa-install");
    await expect(installButton).toBeVisible();
    await expect(installButton).toContainText(/Install app/i);
    await installButton.click();
    await expect
      .poll(() =>
        page.evaluate(() => Boolean((window as unknown as { __installPromptCalled?: boolean }).__installPromptCalled)),
      )
      .toBe(true);

    // Accepting the prompt hides the install button and marks the app installed.
    await page.evaluate(() => {
      (window as unknown as { __resolveInstallChoice: (v: { outcome: "accepted"; platform: string }) => void })
        .__resolveInstallChoice({ outcome: "accepted", platform: "web" });
    });
    await expect(installButton).toHaveCount(0);
  });
});
