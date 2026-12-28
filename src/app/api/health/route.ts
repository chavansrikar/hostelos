import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Liveness/readiness probe used by CI smoke checks and deployment verification.
 * Deliberately exposes no secrets — only backend mode and configuration presence.
 */
export function GET() {
  const backend = process.env.NEXT_PUBLIC_DATA_BACKEND === "supabase" ? "supabase" : "demo";
  const supabaseConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
  return NextResponse.json(
    {
      status: "ok",
      service: "hostelos",
      version: "0.1.0",
      backend,
      backendReady: backend === "demo" || supabaseConfigured,
      timestamp: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
