import { NextResponse } from "next/server";
import { z } from "zod";
import { hasDatabase, withDbRetry, withServiceDb } from "@/lib/db/client";
import { errorResponse, jsonOk, readJson } from "@/lib/db/http";
import { readSessionToken, withSessionContext } from "@/lib/db/session";
import { DomainError, isDomainError } from "@/lib/domain/errors";
import { RATE_LIMITS, clientKeyFromRequest, consumeRateLimit, hashRateLimitKey, rateLimitedBody, retryAfterSeconds } from "@/lib/rate-limit";
import { firstIssueError, issueFollowupSchema, issueStatusQuerySchema } from "@/lib/issues/validation";
import type { IssueFollowup, IssueStatusView } from "@/lib/issues/types";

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
 * Public-safe status lookup by report reference (HOS-XXXXXXXX). Exposes no
 * reporter identity, email, diagnostics or user agent — only the report
 * content, status/resolution, screenshot and follow-ups.
 */
export async function GET(request: Request) {
  if (process.env.NEXT_PUBLIC_DATA_BACKEND !== "neon") return backendUnavailable();
  if (!hasDatabase()) return backendUnavailable();
  try {
    const limit = await consumeRateLimit(
      `issues:status:ip:${hashRateLimitKey(clientKeyFromRequest(request))}`,
      RATE_LIMITS.statusLookupPerIp.limit,
      RATE_LIMITS.statusLookupPerIp.windowSeconds,
    );
    if (!limit.allowed) {
      return NextResponse.json(rateLimitedBody("Too many lookups. Please wait a moment and try again."), {
        status: 429,
        headers: { ...NO_STORE, "Retry-After": String(retryAfterSeconds(limit)) },
      });
    }
    const url = new URL(request.url);
    const parsed = parseWithSchema(issueStatusQuerySchema, {
      reference: url.searchParams.get("reference") ?? "",
    });
    const report = await withDbRetry(() =>
      withServiceDb(async (client) => {
        const { rows } = await client.query<{ data: IssueStatusView }>(
          "select public.get_issue_report_status($1) as data",
          [parsed.reference],
        );
        return rows[0]?.data ?? null;
      }),
    );
    if (!report) throw new DomainError("NOT_FOUND", "Issue report not found.");
    return jsonOk({ report });
  } catch (error) {
    return errorResponse(error);
  }
}

/**
 * Reporter follow-up (feedback or suggestion) on a resolved/closed report.
 * Allowed anonymously (rate-limited per IP) or signed in, in which case the
 * active profile is attached by the RPC from the verified session.
 */
export async function POST(request: Request) {
  if (process.env.NEXT_PUBLIC_DATA_BACKEND !== "neon") return backendUnavailable();
  if (!hasDatabase()) return backendUnavailable();
  try {
    const limit = await consumeRateLimit(
      `issues:followup:ip:${hashRateLimitKey(clientKeyFromRequest(request))}`,
      RATE_LIMITS.followupPerIp.limit,
      RATE_LIMITS.followupPerIp.windowSeconds,
    );
    if (!limit.allowed) {
      return NextResponse.json(rateLimitedBody("Too many follow-ups. Please wait a moment and try again."), {
        status: 429,
        headers: { ...NO_STORE, "Retry-After": String(retryAfterSeconds(limit)) },
      });
    }
    const input = parseWithSchema(issueFollowupSchema, await readJson(request));
    const args = [input.reference, input.kind, input.body];
    const followupSql = "select public.add_issue_followup($1, $2, $3) as data";

    const token = await readSessionToken();
    let followup: IssueFollowup | null = null;
    if (token) {
      try {
        followup = await withSessionContext(token, async (client) => {
          const { rows } = await client.query<{ data: IssueFollowup }>(followupSql, args);
          return rows[0]?.data ?? null;
        });
      } catch (error) {
        // An expired/invalid session should not block an anonymous follow-up.
        if (!(isDomainError(error) && error.code === "NOT_AUTHENTICATED")) throw error;
      }
    }
    if (!followup) {
      followup = await withServiceDb(async (client) => {
        const { rows } = await client.query<{ data: IssueFollowup }>(followupSql, args);
        return rows[0]?.data ?? null;
      });
    }
    if (!followup) throw new DomainError("INTERNAL", "Could not save the follow-up.");
    return jsonOk({ followup }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
