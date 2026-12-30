import { NextResponse } from "next/server";
import { hasDatabase, withDbRetry } from "@/lib/db/client";
import { errorResponse, jsonOk } from "@/lib/db/http";
import { readSessionToken, withSessionContext } from "@/lib/db/session";
import { DomainError } from "@/lib/domain/errors";
import { RATE_LIMITS, consumeRateLimit, hashRateLimitKey, rateLimitedBody, retryAfterSeconds } from "@/lib/rate-limit";
import type { GroupMate } from "@/lib/domain/group";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function neonMode(): boolean {
  return process.env.NEXT_PUBLIC_DATA_BACKEND === "neon";
}

function backendUnavailable(): NextResponse {
  return NextResponse.json(
    { ok: false, error: { code: "INTERNAL", message: "Group member search requires the Neon backend." } },
    { status: 503, headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * Companion search for group exit requests: same-hostel active students with
 * no other active request, matched by name / roll / room. Session scoped; the
 * RPC enforces student-only access and returns at most 20 matches.
 */
export async function GET(request: Request) {
  if (!neonMode() || !hasDatabase()) return backendUnavailable();
  try {
    const token = await readSessionToken();
    if (!token) throw new DomainError("NOT_AUTHENTICATED", "Please sign in to continue.");
    const limit = await consumeRateLimit(
      `mates:${hashRateLimitKey(token)}`,
      RATE_LIMITS.matesPerSession.limit,
      RATE_LIMITS.matesPerSession.windowSeconds,
    );
    if (!limit.allowed) {
      return NextResponse.json(rateLimitedBody("Too many searches. Please wait a moment and try again."), {
        status: 429,
        headers: { "Cache-Control": "no-store", "Retry-After": String(retryAfterSeconds(limit)) },
      });
    }
    const url = new URL(request.url);
    const rawQuery = (url.searchParams.get("q") ?? "").trim();
    if (rawQuery.length > 100) {
      throw new DomainError("VALIDATION", "Search query must be at most 100 characters.", "q");
    }
    const mates = await withDbRetry(() =>
      withSessionContext(token, async (client) => {
        const { rows } = await client.query<{
          id: string;
          full_name: string;
          roll_no: string;
          room_number: string;
        }>("select id, full_name, roll_no, room_number from public.search_exit_request_mates($1::text)", [
          rawQuery,
        ]);
        const result: GroupMate[] = rows.map((row) => ({
          id: row.id,
          fullName: row.full_name ?? "",
          rollNo: row.roll_no ?? "",
          roomNumber: row.room_number ?? "",
        }));
        return result;
      }),
    );
    return jsonOk({ mates });
  } catch (error) {
    return errorResponse(error);
  }
}
