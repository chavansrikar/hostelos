/*
 * HOSTELOS service worker.
 *
 * Scope of caching (deliberately narrow):
 *  - Precache: the static offline notice + PWA icons/manifest.
 *  - Runtime cache: immutable Next.js build assets (/_next/static/*) and icons.
 *  - Navigation requests: network-only, falling back to /offline.html when offline.
 *  - /api/* (and any non-GET, cross-origin, range or RSC request): never intercepted,
 *    never cached. Live hostel data must always come from the backend.
 *
 * Bump CACHE_NAME when PRECACHE_URLS, the caching strategy or cached asset
 * contents (offline.html, favicon, icons) change.
 */
const CACHE_PREFIX = "hostelos-pwa-";
const CACHE_NAME = `${CACHE_PREFIX}v2`;
const OFFLINE_URL = "/offline.html";

const PRECACHE_URLS = [
  OFFLINE_URL,
  "/manifest.webmanifest",
  "/favicon.ico",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
];

function isCacheablePath(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/favicon.ico"
  );
}

function isApiPath(url) {
  return url.pathname === "/api" || url.pathname.startsWith("/api/");
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      // Best-effort precache: one missing asset must not block the worker.
      await Promise.allSettled(
        PRECACHE_URLS.map((path) => cache.add(new Request(path, { cache: "reload" }))),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return;

  // Live API traffic is always network-only.
  if (isApiPath(url)) return;
  if (request.headers.has("range")) return;

  // App navigations: always try the network first; show the offline notice if it fails.
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          return await fetch(request);
        } catch {
          try {
            const cache = await caches.open(CACHE_NAME);
            const offline = await cache.match(OFFLINE_URL);
            if (offline) return offline;
          } catch {
            // Fall through to the inline response below.
          }
          return new Response("You are offline. Reconnect and try again.", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          });
        }
      })(),
    );
    return;
  }

  // RSC payloads and other dynamic GETs are not cached.
  if (url.searchParams.has("_rsc")) return;
  if (!isCacheablePath(url)) return;

  // Immutable static assets: cache-first, then network (and remember the response).
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response && response.ok && response.type === "basic") {
        try {
          await cache.put(request, response.clone());
        } catch {
          // Quota or storage denial: still serve the network response.
        }
      }
      return response;
    })(),
  );
});
