import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";

const PUBLIC_DIR = path.join(process.cwd(), "public");

function readPublic(relativePath: string): string {
  return fs.readFileSync(path.join(PUBLIC_DIR, relativePath), "utf8");
}

describe("PWA manifest & static assets", () => {
  it("declares a standalone, installable manifest with 192/512/maskable icons", () => {
    const value = manifest();
    expect(value.display).toBe("standalone");
    expect(value.start_url).toBe("/");
    expect(value.scope).toBe("/");
    expect(value.theme_color).toBe("#0a47a9");

    const icons = value.icons ?? [];
    const bySrc = new Map(icons.map((icon) => [icon.src, icon]));
    expect(bySrc.get("/icons/icon-192.png")).toMatchObject({ sizes: "192x192", type: "image/png", purpose: "any" });
    expect(bySrc.get("/icons/icon-512.png")).toMatchObject({ sizes: "512x512", type: "image/png", purpose: "any" });
    expect(bySrc.get("/icons/icon-maskable-512.png")).toMatchObject({
      sizes: "512x512",
      type: "image/png",
      purpose: "maskable",
    });

    for (const icon of icons) {
      const file = path.join(PUBLIC_DIR, icon.src!);
      expect(fs.existsSync(file), `${icon.src} exists`).toBe(true);
      const bytes = fs.readFileSync(file);
      // PNG magic number.
      expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    }

    const shortcutUrls = (value.shortcuts ?? []).map((shortcut) => shortcut.url);
    expect(shortcutUrls).toContain("/report");
    expect(shortcutUrls).toContain("/report/status");
  });

  it("ships a service worker that precaches the offline page and never caches /api/*", () => {
    const sw = readPublic("sw.js");
    expect(sw).toContain("/offline.html");
    expect(sw).toContain("hostelos-pwa-");
    expect(sw).toContain("isApiPath");
    expect(sw).toContain('url.pathname === "/api" || url.pathname.startsWith("/api/")');
    expect(sw).toContain("fetch(request)");
    expect(sw).toContain("caches.open(CACHE_NAME)");
    // API requests must return before any cache handling.
    const apiGuard = sw.indexOf("if (isApiPath(url)) return;");
    const navigationHandler = sw.indexOf('request.mode === "navigate"');
    expect(apiGuard).toBeGreaterThan(-1);
    expect(navigationHandler).toBeGreaterThan(apiGuard);
    // Every precached URL except Next-generated routes must exist as a static file.
    for (const asset of [
      "offline.html",
      "icons/icon-192.png",
      "icons/icon-512.png",
      "icons/icon-maskable-512.png",
      "icons/apple-touch-icon.png",
    ]) {
      expect(fs.existsSync(path.join(PUBLIC_DIR, asset)), `${asset} exists`).toBe(true);
    }
    // Favicon comes from the app metadata file; the manifest route is Next-generated.
    expect(fs.existsSync(path.join(process.cwd(), "src", "app", "favicon.ico"))).toBe(true);
    expect(sw).toContain("/manifest.webmanifest");
  });

  it("offline notice is self-contained and localized", () => {
    const html = readPublic("offline.html");
    expect(html).toContain('data-testid="offline-page"');
    expect(html).toContain('name="viewport"');
    expect(html).toContain('lang="te"');
    expect(html).toContain('lang="hi"');
    expect(html).not.toContain("<script src=");
    expect(html).not.toContain('rel="stylesheet"');
    expect(html).not.toMatch(/https?:\/\//);
  });
});
