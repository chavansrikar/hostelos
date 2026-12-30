import { NextResponse } from "next/server";
import { z } from "zod";
import { hasDatabase, withDbRetry, withServiceDb } from "@/lib/db/client";
import { errorResponse, jsonOk, readJson } from "@/lib/db/http";
import { readSessionToken, withSessionContext } from "@/lib/db/session";
import { DomainError, isDomainError } from "@/lib/domain/errors";
import { RATE_LIMITS, clientKeyFromRequest, consumeRateLimit, hashRateLimitKey, retryAfterSeconds } from "@/lib/rate-limit";
import {
  firstIssueError,
  issueListQuerySchema,
  issueSubmitSchema,
  issueUpdateSchema,
} from "@/lib/issues/validation";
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

function neonMode(): boolean {
  return process.env.NEXT_PUBLIC_DATA_BACKEND === "neon";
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
 * Owner-only inbox of live issue, suggestion and feedback reports (newest
 * first). Optional `?status=` and `?kind=` filters. Authorization is enforced
 * inside the SECURITY DEFINER RPC `owner_list_issue_reports` (super_admin).
 */
export async function GET(request: Request) {
  if (!neonMode()) return backendUnavailable();
  if (!hasDatabase()) return backendUnavailable();
  try {
    const url = new URL(request.url);
    const parsed = parseWithSchema(issueListQuerySchema, {
      status: url.searchParams.get("status") || undefined,
      kind: url.searchParams.get("kind") || undefined,
    });
    const token = await readSessionToken();
    if (!token) throw new DomainError("NOT_AUTHENTICATED", "Please sign in to continue.");
    const issues = await withDbRetry(() =>
      withSessionContext(token, async (client) => {
        const { rows } = await client.query<{ data: IssueReport[] }>(
          "select public.owner_list_issue_reports($1, $2) as data",
          [parsed.status ?? null, parsed.kind ?? null],
        );
        return rows[0]?.data ?? [];
      }),
    );
    return jsonOk({ issues });
  } catch (error) {
    return errorResponse(error);
  }
}

/**
 * Submit an issue, suggestion or feedback. Works signed in (profile attached)
 * or anonymously. Rate-limited per client IP; the RPC validates every field
 * and the caller's identity comes only from the verified session.
 */
export async function POST(request: Request) {
  if (!neonMode()) return backendUnavailable();
  if (!hasDatabase()) return backendUnavailable();
  try {
    const limit = await consumeRateLimit(
      `issues:ip:${hashRateLimitKey(clientKeyFromRequest(request))}`,
      RATE_LIMITS.issuesPerIp.limit,
      RATE_LIMITS.issuesPerIp.windowSeconds,
    );
    if (!limit.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: { code: "RATE_LIMITED", message: "Too many reports submitted. Please wait a minute and try again." },
        },
        { status: 429, headers: { ...NO_STORE, "Retry-After": String(retryAfterSeconds(limit)) } },
      );
    }
    const input = parseWithSchema(issueSubmitSchema, await readJson(request));
    const userAgent = request.headers.get("user-agent")?.slice(0, 500) ?? input.userAgent ?? null;
    const args = [
      input.title,
      input.description,
      input.category,
      input.severity,
      input.pageUrl,
      userAgent,
      JSON.stringify(input.diagnostics ?? {}),
      input.kind,
      input.correction,
      input.screenshot ? JSON.stringify(input.screenshot) : null,
    ];
    const submitSql =
      "select public.submit_issue_report($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10::jsonb) as data";

    const token = await readSessionToken();
    let issue: IssueReport | null = null;
    if (token) {
      try {
        issue = await withSessionContext(token, async (client) => {
          const { rows } = await client.query<{ data: IssueReport }>(submitSql, args);
          return rows[0]?.data ?? null;
        });
      } catch (error) {
        // An expired/invalid session should not block an otherwise valid report.
        if (!(isDomainError(error) && error.code === "NOT_AUTHENTICATED")) throw error;
      }
    }
    if (!issue) {
      issue = await withServiceDb(async (client) => {
        const { rows } = await client.query<{ data: IssueReport }>(submitSql, args);
        return rows[0]?.data ?? null;
      });
    }
    if (!issue) throw new DomainError("INTERNAL", "Could not save the report.");
    return jsonOk({ issue }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Owner triage: update status and optional resolution note (audited in SQL). */
export async function PATCH(request: Request) {
  if (!neonMode()) return backendUnavailable();
  if (!hasDatabase()) return backendUnavailable();
  try {
    const input = parseWithSchema(issueUpdateSchema, await readJson(request));
    const token = await readSessionToken();
    if (!token) throw new DomainError("NOT_AUTHENTICATED", "Please sign in to continue.");
    const issue = await withSessionContext(token, async (client) => {
      const { rows } = await client.query<{ data: IssueReport }>(
        "select public.owner_update_issue_report($1::uuid, $2, $3) as data",
        [input.id, input.status, input.note === undefined ? null : input.note],
      );
      return rows[0]?.data ?? null;
    });
    if (!issue) throw new DomainError("NOT_FOUND", "Issue report not found.");
    return jsonOk({ issue });
  } catch (error) {
    return errorResponse(error);
  }
}
