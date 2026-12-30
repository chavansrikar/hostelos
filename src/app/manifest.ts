import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "HOSTELOS — Smart Hostel Operations",
    short_name: "HOSTELOS",
    description: "Accessible hostel exit and return management for owners, wardens and students.",
    start_url: "/",
    display: "standalone",
    background_color: "#f8f5f1",
    theme_color: "#0a47a9",
    icons: [{ src: "/favicon.ico", sizes: "any", type: "image/x-icon" }],
  };
}
