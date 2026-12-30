import type { NextConfig } from "next";

export interface SecurityHeader {
  key: string;
  value: string;
}

/**
 * Security headers applied to every route (pages, API and static assets).
 *
 * The CSP allows 'unsafe-inline' for scripts/styles because the App Router
 * emits inline hydration/RSC payloads and the theme bootstrap runs inline;
 * everything else is locked down (self-only connections, no objects, no
 * framing, self-only forms/base). Development additionally permits eval (React
 * refresh) and websocket/HMR connections.
 */
export function buildSecurityHeaders(nodeEnv: string = process.env.NODE_ENV ?? "development"): SecurityHeader[] {
  const isDev = nodeEnv !== "production";
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src 'self'${isDev ? " ws: wss: http: https:" : ""}`,
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");

  const headers: SecurityHeader[] = [
    { key: "Content-Security-Policy", value: csp },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      // Camera/microphone are used by the profile photo capture and voice
      // input features; geolocation is required for geofenced returns.
      value: "camera=(self), microphone=(self), geolocation=(self), payment=(), usb=()",
    },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    { key: "X-DNS-Prefetch-Control", value: "off" },
  ];
  if (!isDev) {
    headers.push({ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" });
  }
  return headers;
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // Use the real pg driver at runtime instead of bundling it into server chunks.
  serverExternalPackages: ["pg"],
  async headers() {
    return [
      { source: "/(.*)", headers: buildSecurityHeaders() },
      {
        // The service worker must always be revalidated so updates roll out
        // promptly, and it must be allowed to control the whole origin.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
