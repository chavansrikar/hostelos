import { createHash, timingSafeEqual } from "node:crypto";

/**
 * API-key authentication for `/api/v1/integration/*`.
 *
 * Keys come from the comma-separated `INTEGRATION_API_KEYS` env var. Each entry
 * is either a raw key or `label=key` (labels are used for rate-limit buckets
 * and responses, never the secret). Keys shorter than 16 characters are
 * ignored so weak keys cannot be configured by accident.
 */
export const MIN_INTEGRATION_KEY_LENGTH = 16;

export interface IntegrationKey {
  label: string;
  secret: string;
}

export function parseIntegrationKeys(raw: string | undefined | null): IntegrationKey[] {
  if (!raw) return [];
  const keys: IntegrationKey[] = [];
  const seen = new Set<string>();
  raw.split(",").forEach((entry, index) => {
    const trimmed = entry.trim();
    if (!trimmed) return;
    const eq = trimmed.indexOf("=");
    const label = eq > 0 ? trimmed.slice(0, eq).trim() : "";
    const secret = (eq > 0 ? trimmed.slice(eq + 1) : trimmed).trim();
    if (secret.length < MIN_INTEGRATION_KEY_LENGTH) return;
    if (seen.has(secret)) return;
    seen.add(secret);
    keys.push({ label: label || `key-${index + 1}`, secret });
  });
  return keys;
}

/** True when at least one usable integration key is configured. */
export function hasIntegrationKeys(raw: string | undefined = process.env.INTEGRATION_API_KEYS): boolean {
  return parseIntegrationKeys(raw).length > 0;
}

export type IntegrationAuthResult =
  | { ok: true; key: IntegrationKey }
  | { ok: false; status: 401 | 503; code: "NOT_AUTHENTICATED" | "INTEGRATION_DISABLED"; message: string };

function sha256(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

function readPresentedKey(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (header) {
    const match = /^Bearer\s+(.+)$/i.exec(header.trim());
    if (match?.[1]) return match[1].trim();
  }
  const apiKey = request.headers.get("x-api-key");
  if (apiKey && apiKey.trim()) return apiKey.trim();
  return null;
}

/**
 * Verifies `Authorization: Bearer <key>` or `x-api-key` against the configured
 * keys using constant-time digest comparison. Returns 503 when no keys are
 * configured and 401 for missing/invalid credentials.
 */
export function authenticateIntegrationRequest(
  request: Request,
  rawKeys: string | undefined = process.env.INTEGRATION_API_KEYS,
): IntegrationAuthResult {
  const keys = parseIntegrationKeys(rawKeys);
  if (keys.length === 0) {
    return {
      ok: false,
      status: 503,
      code: "INTEGRATION_DISABLED",
      message: "The integration API is not configured. Set INTEGRATION_API_KEYS on the server.",
    };
  }
  const presented = readPresentedKey(request);
  if (!presented) {
    return {
      ok: false,
      status: 401,
      code: "NOT_AUTHENTICATED",
      message: "Provide an integration API key via Authorization: Bearer <key> or x-api-key.",
    };
  }
  const presentedDigest = sha256(presented);
  let matched: IntegrationKey | null = null;
  for (const key of keys) {
    const candidate = sha256(key.secret);
    const equal = candidate.length === presentedDigest.length && timingSafeEqual(candidate, presentedDigest);
    if (equal && !matched) matched = key;
  }
  if (!matched) {
    return {
      ok: false,
      status: 401,
      code: "NOT_AUTHENTICATED",
      message: "Invalid integration API key.",
    };
  }
  return { ok: true, key: matched };
}
