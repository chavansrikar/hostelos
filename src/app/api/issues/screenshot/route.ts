import { NextResponse } from "next/server";
import { z } from "zod";
import { hasDatabase } from "@/lib/db/client";
import { errorResponse, jsonOk, readJson } from "@/lib/db/http";
import { readSessionToken, withSessionContext } from "@/lib/db/session";
import { DomainError } from "@/lib/domain/errors";
import { RATE_LIMITS, consumeRateLimit, hashRateLimitKey, rateLimitedBody, retryAfterSeconds } from "@/lib/rate-limit";
import { firstIssueError, issueScreenshotDeleteSchema } from "@/lib/issues/validation";
import type { IssueReport } from "@/lib/issues/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store" } as const;

function backendUnavailable(): NextResponse {
  return NextResponse.json(
    { ok: false, error: { code: "INTERNAL", message: "Issue reports require the Neon backend." } },
    { status: 503, headers: NO_STORE },
  );
}

function parseWithSchema<T>(schema: z.ZodType<T>, value: unknown): T {
  try {
    return schema.parse(value);
  } catch (error) {
    if (error instanceof z.ZodError) {
      const first = firstIssueError(error);
      throw new DomainError("VALIDATION", first.message, first.field);
    }
    throw error;
  }
}

/**
 * Owner-only screenshot deletion. The SECURITY DEFINER RPC
 * `owner_delete_issue_screenshot` enforces super_admin, requires the report to
 * be resolved or closed, deletes the screenshot, writes an audit entry and
 * returns the updated report.
 */
export async function DELETE(request: Request) {
  if (process.env.NEXT_PUBLIC_DATA_BACKEND !== "neon") return backendUnavailable();
  if (!hasDatabase()) return backendUnavailable();
  try {
    const token = await readSessionToken();
    if (!token) throw new DomainError("NOT_AUTHENTICATED", "Please sign in to continue.");

    const limit = await consumeRateLimit(
      `issues:screenshot:${hashRateLimitKey(token)}`,
      RATE_LIMITS.commandPerSession.limit,
      RATE_LIMITS.commandPerSession.windowSeconds,
    );
    if (!limit.allowed) {
      return NextResponse.json(rateLimitedBody("Too many changes at once. Please wait a moment and try again."), {
        status: 429,
        headers: { ...NO_STORE, "Retry-After": String(retryAfterSeconds(limit)) },
      });
    }

    const input = parseWithSchema(issueScreenshotDeleteSchema, await readJson(request));
    const issue = await withSessionContext(token, async (client) => {
      const { rows } = await client.query<{ data: IssueReport }>(
        "select public.owner_delete_issue_screenshot($1::uuid) as data",
        [input.issueId],
      );
      return rows[0]?.data ?? null;
    });
    if (!issue) throw new DomainError("NOT_FOUND", "Issue report not found.");
    return jsonOk({ issue });
  } catch (error) {
    return errorResponse(error);
  }
}
