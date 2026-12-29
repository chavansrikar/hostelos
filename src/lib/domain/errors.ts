export type ErrorCode =
  | "FORBIDDEN"
  | "INVALID_TRANSITION"
  | "VERSION_CONFLICT"
  | "DUPLICATE_ACTIVE_REQUEST"
  | "VALIDATION"
  | "NOT_FOUND"
  | "NOT_AUTHENTICATED"
  | "GEOFENCE_REQUIRED"
  | "OUTSIDE_GEOFENCE"
  | "LOW_ACCURACY"
  | "STALE_LOCATION"
  | "INVALID_LOCATION"
  | "MANUAL_VERIFICATION_BLOCKED"
  | "REASON_REQUIRED"
  | "INTERNAL";

/** Typed domain error shared by the demo backend and the Supabase adapter. */
export class DomainError extends Error {
  readonly code: ErrorCode;
  readonly field?: string;

  constructor(code: ErrorCode, message: string, field?: string) {
    super(message);
    this.name = "DomainError";
    this.code = code;
    this.field = field;
  }
}

export function isDomainError(error: unknown): error is DomainError {
  return (
    error instanceof DomainError ||
    (typeof error === "object" &&
      error !== null &&
      (error as { name?: unknown }).name === "DomainError" &&
      "code" in error &&
      "message" in error &&
      typeof (error as { code: unknown }).code === "string")
  );
}

/** Maps an error thrown by a Supabase RPC (`message = "CODE: detail"`). */
export function domainErrorFromRpc(message: string): DomainError {
  const [codePart, ...rest] = message.split(":");
  const code = (codePart || "").trim() as ErrorCode;
  const detail = rest.join(":").trim();
  const known: ErrorCode[] = [
    "FORBIDDEN",
    "INVALID_TRANSITION",
    "VERSION_CONFLICT",
    "DUPLICATE_ACTIVE_REQUEST",
    "VALIDATION",
    "NOT_FOUND",
    "NOT_AUTHENTICATED",
    "GEOFENCE_REQUIRED",
    "OUTSIDE_GEOFENCE",
    "LOW_ACCURACY",
    "STALE_LOCATION",
    "INVALID_LOCATION",
    "MANUAL_VERIFICATION_BLOCKED",
    "REASON_REQUIRED",
  ];
  if (known.includes(code)) {
    return new DomainError(code, detail || message, code === "VALIDATION" ? detail : undefined);
  }
  if (message.includes("one_active_exit_request_per_student")) {
    return new DomainError(
      "DUPLICATE_ACTIVE_REQUEST",
      "You already have an active exit request.",
    );
  }
  return new DomainError("INTERNAL", message || "Something went wrong");
}
