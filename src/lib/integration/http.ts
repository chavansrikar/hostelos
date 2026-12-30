import { NextResponse } from "next/server";
import { z } from "zod";
import { hasDatabase, isTransientDbError, withDbRetry } from "@/lib/db/client";
import { DomainError, isDomainError } from "@/lib/domain/errors";
import { statusForErrorCode, toDomainError } from "@/lib/db/http";
import { firstIssueError } from "@/lib/issues/validation";
import { RATE_LIMITS, consumeRateLimit, retryAfterSeconds } from "@/lib/rate-limit";
import { authenticateIntegrationRequest, type IntegrationKey } from "./keys";

const HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "X-Integration-Api-Version": "1",
} as const;

function errorJson(
  status: number,
  code: string,
  message: string,
  extraHeaders?: Record<string, string>,
): NextResponse {
  return NextResponse.json(
    { ok: false, error: { code, message } },
    { status, headers: { ...HEADERS, ...extraHeaders } },
  );
}

/** Parses and validates query params with `schema`, throwing VALIDATION. */
export function parseIntegrationQuery<T>(schema: z.ZodType<T>, source: Record<string, string>): T {
  try {
    return schema.parse(source);
  } catch (error) {
    if (error instanceof z.ZodError) {
      const first = firstIssueError(error);
      throw new DomainError("VALIDATION", first.message, first.field);
    }
    throw error;
  }
}

export interface IntegrationContext {
  key: IntegrationKey;
}

/**
 * Wraps an integration route handler with backend readiness, API-key auth
 * (Authorization: Bearer or x-api-key), per-key rate limiting, and consistent
 * JSON errors. Every route is read-only.
 */
export async function withIntegration(
  request: Request,
  handler: (ctx: IntegrationContext) => Promise<Record<string, unknown>>,
): Promise<NextResponse> {
  if (process.env.NEXT_PUBLIC_DATA_BACKEND !== "neon" || !hasDatabase()) {
    return errorJson(
      503,
      "SERVICE_UNAVAILABLE",
      "The integration API requires the Neon backend and a configured database.",
    );
  }
  const auth = authenticateIntegrationRequest(request);
  if (!auth.ok) {
    return errorJson(auth.status, auth.code, auth.message);
  }
  const limit = await consumeRateLimit(
    `integration:${auth.key.label}`,
    RATE_LIMITS.integrationPerKey.limit,
    RATE_LIMITS.integrationPerKey.windowSeconds,
  );
  if (!limit.allowed) {
    return errorJson(429, "RATE_LIMITED", "Integration rate limit exceeded. Try again shortly.", {
      "Retry-After": String(retryAfterSeconds(limit)),
    });
  }
  try {
    // Every integration handler is read-only, so transient connection failures
    // are safe to retry with backoff before surfacing a 503.
    const payload = await withDbRetry(() => handler({ key: auth.key }));
    return NextResponse.json({ ok: true, ...payload }, { status: 200, headers: HEADERS });
  } catch (error) {
    if (!isDomainError(error) && isTransientDbError(error)) {
      console.error("[integration] transient database error — responding 503 with Retry-After");
      return errorJson(503, "SERVICE_UNAVAILABLE", "The service is temporarily busy. Please try again shortly.", {
        "Retry-After": "2",
      });
    }
    if (isDomainError(error)) {
      return errorJson(statusForErrorCode(error.code), error.code, error.message);
    }
    const domain = toDomainError(error);
    if (domain.code !== "INTERNAL") {
      return errorJson(statusForErrorCode(domain.code), domain.code, domain.message);
    }
    console.error(
      "[integration] request failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return errorJson(500, "INTERNAL", "Integration request failed.");
  }
}
