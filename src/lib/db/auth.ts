import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "hostelos_session";

/** Session lifetime in seconds (default 7 days, override with SESSION_TTL_HOURS). */
export function sessionTtlSeconds(): number {
  const hours = Number(process.env.SESSION_TTL_HOURS);
  if (Number.isFinite(hours) && hours >= 1 && hours <= 24 * 30) return Math.round(hours * 3600);
  return 7 * 24 * 3600;
}

export interface PasswordHash {
  hash: string;
  salt: string;
  algo: "scrypt";
}

/** scrypt password hashing with a per-user random salt (64-byte derived key). */
export function hashPassword(password: string): PasswordHash {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return { hash, salt, algo: "scrypt" };
}

export function verifyPassword(password: string, salt: string, expectedHashHex: string): boolean {
  try {
    const actual = scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHashHex, "hex");
    if (expected.length !== actual.length) return false;
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Only the SHA-256 digest of a session token is stored in the database. */
export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function sessionCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production" || process.env.VERCEL === "1",
    path: "/",
    maxAge: maxAgeSeconds,
  };
}
