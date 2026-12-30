import { NextResponse } from "next/server";
import { checkDatabaseHealth, hasDatabase } from "@/lib/db/client";
import { hasIntegrationKeys } from "@/lib/integration/keys";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Liveness/readiness probe used by CI smoke checks and deployment verification.
 * Deliberately exposes no secrets — only backend mode and configuration presence.
 * Database readiness is bounded by a short timeout so a stalled pool degrades
 * to 503 rather than hanging the probe.
 */
export async function GET() {
  const neonMode = process.env.NEXT_PUBLIC_DATA_BACKEND === "neon";
  const backend = neonMode ? "neon" : "demo";
  const databaseOk = neonMode && hasDatabase() ? await checkDatabaseHealth(2500) : false;
  const backendReady = backend === "demo" || databaseOk;
  return NextResponse.json(
    {
      status: backendReady ? "ok" : "degraded",
      service: "hostelos",
      version: "0.2.0",
      backend,
      backendReady,
      database: hasDatabase() ? "configured" : "missing",
      demoData: true,
      integrationApi: hasIntegrationKeys(),
      timestamp: new Date().toISOString(),
    },
    { status: backendReady ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
