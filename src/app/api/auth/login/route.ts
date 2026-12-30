import { NextResponse } from "next/server";
import { z } from "zod";
import { DomainError } from "@/lib/domain/errors";
import { withServiceDb } from "@/lib/db/client";
import { RATE_LIMITS, clientKeyFromRequest, consumeRateLimit, hashRateLimitKey, retryAfterSeconds } from "@/lib/rate-limit";
import {
  SESSION_COOKIE,
  generateSessionToken,
  hashSessionToken,
  sessionCookieOptions,
  sessionTtlSeconds,
  verifyPassword,
} from "@/lib/db/auth";
import { applyUserContext } from "@/lib/db/session";
import { SNAPSHOT_SQL, mapSnapshot, type SnapshotData } from "@/lib/db/snapshot";
import { errorResponse, jsonOk, readJson } from "@/lib/db/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const loginSchema = z.object({
  email: z.string().trim().min(3).max(200),
  password: z.string().min(1).max(200),
});

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

type LoginResult =
  | { error: DomainError }
  | {
      token: string;
      ttl: number;
      profileId: string;
      role: string;
      signedInAt: string;
      snapshot: ReturnType<typeof mapSnapshot>;
    };

const NO_STORE = { "Cache-Control": "no-store" } as const;

function rateLimitedResponse(limit: { resetAt: string }): NextResponse {
  return NextResponse.json(
    {
      ok: false,
      error: { code: "RATE_LIMITED", message: "Too many sign-in attempts. Please wait a moment and try again." },
    },
    { status: 429, headers: { ...NO_STORE, "Retry-After": String(retryAfterSeconds(limit)) } },
  );
}

export async function POST(request: Request) {
  try {
    // Distributed fixed-window limits (migration 0017) shared across instances:
    // generous per-IP cap for campus NATs plus a strict per-email cap that
    // complements the database account lockout.
    const ipLimit = await consumeRateLimit(
      `login:ip:${hashRateLimitKey(clientKeyFromRequest(request))}`,
      RATE_LIMITS.loginPerIp.limit,
      RATE_LIMITS.loginPerIp.windowSeconds,
    );
    if (!ipLimit.allowed) return rateLimitedResponse(ipLimit);

    const parsed = loginSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      throw new DomainError("VALIDATION", "Enter your email and password.");
    }
    const email = parsed.data.email.trim().toLowerCase();
    const password = parsed.data.password;
    const emailLimit = await consumeRateLimit(
      `login:email:${hashRateLimitKey(email)}`,
      RATE_LIMITS.loginPerEmail.limit,
      RATE_LIMITS.loginPerEmail.windowSeconds,
    );
    if (!emailLimit.allowed) return rateLimitedResponse(emailLimit);
    const userAgent = (request.headers.get("user-agent") ?? "").slice(0, 500) || null;

    const result = await withServiceDb<LoginResult>(async (client) => {
      await client.query("begin");
      try {
        const { rows } = await client.query<{
          profile_id: string;
          role: string;
          status: string;
          password_hash: string;
          password_salt: string;
          failed_attempts: number;
          locked_until: Date | string | null;
        }>(
          `select u.profile_id, u.password_hash, u.password_salt, u.failed_attempts, u.locked_until,
                  p.role, p.status
             from public.app_users u
             join public.profiles p on p.id = u.profile_id
            where lower(p.email) = lower($1)
            limit 1`,
          [email],
        );
        const row = rows[0];
        if (!row) {
          await client.query("commit");
          return { error: new DomainError("NOT_AUTHENTICATED", "Invalid email or password.") };
        }
        if (row.locked_until && new Date(row.locked_until).getTime() > Date.now()) {
          await client.query("commit");
          return {
            error: new DomainError("FORBIDDEN", "Too many failed attempts. Please try again in a few minutes."),
          };
        }
        if (row.status !== "active") {
          await client.query("commit");
          return { error: new DomainError("FORBIDDEN", "This account is inactive. Contact the hostel office.") };
        }
        if (!verifyPassword(password, row.password_salt, row.password_hash)) {
          const next = (row.failed_attempts ?? 0) + 1;
          if (next >= MAX_FAILED_ATTEMPTS) {
            await client.query(
              `update public.app_users
                  set failed_attempts = 0,
                      locked_until = now() + ($2 * interval '1 minute'),
                      updated_at = now()
                where profile_id = $1`,
              [row.profile_id, LOCK_MINUTES],
            );
          } else {
            await client.query(
              "update public.app_users set failed_attempts = $2, updated_at = now() where profile_id = $1",
              [row.profile_id, next],
            );
          }
          await client.query("commit");
          return {
            error: new DomainError(
              "NOT_AUTHENTICATED",
              next >= MAX_FAILED_ATTEMPTS
                ? "Too many failed attempts. Account locked for 15 minutes."
                : "Invalid email or password.",
            ),
          };
        }

        const token = generateSessionToken();
        const tokenHash = hashSessionToken(token);
        const ttl = sessionTtlSeconds();
        // One round-trip: reset the failure counter and create the session row.
        const sessionInsert = await client.query<{ created_at: Date | string }>(
          `with reset as (
             update public.app_users
                set failed_attempts = 0, locked_until = null, last_login_at = now(), updated_at = now()
              where profile_id = $2
           )
           insert into public.app_sessions (token_hash, profile_id, expires_at, user_agent)
           values ($1, $2, now() + ($3 * interval '1 second'), $4)
           returning created_at`,
          [tokenHash, row.profile_id, ttl, userAgent],
        );
        const createdAt = sessionInsert.rows[0]?.created_at;
        const signedInAt = createdAt instanceof Date ? createdAt.toISOString() : new Date(createdAt ?? Date.now()).toISOString();

        await applyUserContext(client, row.profile_id);
        // One round-trip: record the sign-in audit entry and load the RLS snapshot.
        const snap = await client.query<{ data: SnapshotData }>(
          `select public.record_sign_in() as recorded, (${SNAPSHOT_SQL}) as data`,
        );
        const snapshot = mapSnapshot(snap.rows[0]?.data ?? {});
        await client.query("commit");
        return { token, ttl, profileId: row.profile_id, role: row.role, signedInAt, snapshot };
      } catch (error) {
        await client.query("rollback").catch(() => {});
        throw error;
      }
    });

    if ("error" in result) return errorResponse(result.error);

    const response = jsonOk({
      backend: "neon",
      demoData: true,
      profileId: result.profileId,
      role: result.role,
      db: result.snapshot,
      session: { profileId: result.profileId, signedInAt: result.signedInAt },
    });
    response.cookies.set(SESSION_COOKIE, result.token, sessionCookieOptions(result.ttl));
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
