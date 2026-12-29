import { createHash } from "node:crypto";

/**
 * Deterministic UUID for a demo-seed string id (e.g. "p-owner" → uuid).
 * Keeps foreign keys stable every time the demo seed is loaded into Postgres.
 */
export function seedUuid(id: string): string {
  const hex = createHash("sha1").update(`hostelos:seed:v1:${id}`).digest("hex");
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `5${hex.slice(13, 16)}`,
    `${variant}${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join("-");
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}
