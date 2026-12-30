import type { MetadataRoute } from "next";

/**
 * PWA web app manifest. Served by Next at `/manifest.webmanifest` and linked
 * from `src/app/layout.tsx`. Icons live in `public/icons/` and are regenerated
 * with `scripts/generate-pwa-icons.py`.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "HOSTELOS — Smart Hostel Operations",
    short_name: "HOSTELOS",
    description:
      "Accessible hostel exit and return management for owners, wardens and students at ACE Engineering College.",
    lang: "en",
    dir: "ltr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "any",
    background_color: "#f8f5f1",
    theme_color: "#0a47a9",
    categories: ["education", "productivity", "utilities"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      {
        name: "Report a problem",
        short_name: "Report",
        description: "Report a bug, error, suggestion or feedback with an annotated screenshot.",
        url: "/report",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Track a report",
        short_name: "Track",
        description: "Check the status of a HOSTELOS report by reference.",
        url: "/report/status",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
    ],
  };
}
