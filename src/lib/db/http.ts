import { NextResponse } from "next/server";
import { DomainError, domainErrorFromRpc, isDomainError, type ErrorCode } from "@/lib/domain/errors";
import { isTransientDbError } from "./client";

/** HTTP status per domain error code. */
export function statusForErrorCode(code: ErrorCode): number {
  switch (code) {
    case "NOT_AUTHENTICATED":
      return 401;
    case "FORBIDDEN":
      return 403;
    case "NOT_FOUND":
      return 404;
    case "VERSION_CONFLICT":
    case "INVALID_TRANSITION":
    case "DUPLICATE_ACTIVE_REQUEST":
      return 409;
    case "VALIDATION":
    case "GEOFENCE_REQUIRED":
    case "OUTSIDE_GEOFENCE":
    case "LOW_ACCURACY":
    case "STALE_LOCATION":
    case "INVALID_LOCATION":
    case "MANUAL_VERIFICATION_BLOCKED":
    case "REASON_REQUIRED":
      return 422;
    default:
      return 500;
  }
}

interface PgError {
  code?: string;
  message?: string;
  constraint?: string;
  detail?: string;
}

function isPgError(error: unknown): error is PgError {
  return typeof error === "object" && error !== null && "code" in error && typeof (error as PgError).code === "string";
}

/** Maps PostgreSQL errors (including RPC `CODE: detail` raises) to DomainError. */
export function toDomainError(error: unknown): DomainError {
  if (isDomainError(error)) return error;
  if (isTransientDbError(error)) {
    return new DomainError("INTERNAL", "The service is temporarily busy. Please try again in a moment.");
  }
  if (isPgError(error)) {
    const code = error.code ?? "";
    const message = error.message ?? "";
    if (code === "P0001") {
      const mapped = domainErrorFromRpc(message);
      if (mapped.code !== "INTERNAL") return mapped;
      return new DomainError("VALIDATION", message || "The request could not be completed.");
    }
    if (code === "42501") {
      return new DomainError("FORBIDDEN", "You do not have permission to perform this action.");
    }
    if (code === "23505") {
      if ((error.constraint ?? "").includes("one_active_exit_request_per_student") || message.includes("one_active_exit_request_per_student")) {
        return new DomainError("DUPLICATE_ACTIVE_REQUEST", "You already have an active exit request.");
      }
      if (message.includes("one_active_exit_request_per_student")) {
        return new DomainError("DUPLICATE_ACTIVE_REQUEST", "You already have an active exit request.");
      }
      return new DomainError("VALIDATION", "A record with this value already exists.");
    }
    if (["22P02", "23514", "23502", "22007", "22008", "22001", "23503", "22023"].includes(code)) {
      return new DomainError("VALIDATION", "Please check the submitted values and try again.");
    }
  }
  if (error instanceof Error) {
    // Never surface raw driver/runtime messages to clients in production paths.
    const message = process.env.NODE_ENV !== "production" && error.message ? error.message : "Something went wrong. Please try again.";
    return new DomainError("INTERNAL", message);
  }
  return new DomainError("INTERNAL", "Something went wrong. Please try again.");
}

const NO_STORE = { "Cache-Control": "no-store" } as const;

export function jsonOk<T extends Record<string, unknown>>(payload: T, init?: { status?: number }): NextResponse {
  return NextResponse.json({ ok: true, ...payload }, { status: init?.status ?? 200, headers: NO_STORE });
}

export function errorResponse(error: unknown): NextResponse {
  if (!isDomainError(error) && isTransientDbError(error)) {
    console.error("[api] transient database error — responding 503 with Retry-After");
    return NextResponse.json(
      {
        ok: false,
        error: { code: "INTERNAL", message: "The service is temporarily busy. Please try again in a moment." },
      },
      { status: 503, headers: { ...NO_STORE, "Retry-After": "2" } },
    );
  }
  const domain = toDomainError(error);
  return NextResponse.json(
    {
      ok: false,
      error: {
        code: domain.code,
        message: domain.message,
        ...(domain.field ? { field: domain.field } : {}),
      },
    },
    { status: statusForErrorCode(domain.code), headers: NO_STORE },
  );
}

/** Safely parse a JSON request body; rejects malformed JSON as VALIDATION. */
export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new DomainError("VALIDATION", "Request body must be valid JSON.");
  }
}
