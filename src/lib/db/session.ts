import type { PoolClient } from "pg";
import { cookies } from "next/headers";
import { DomainError } from "@/lib/domain/errors";
import { withServiceDb } from "./client";
import { SESSION_COOKIE, hashSessionToken } from "./auth";

export interface SessionInfo {
  profileId: string;
  role: string;
  signedInAt: string;
}

/** Reads the HttpOnly session cookie in a route handler / server context. */
export async function readSessionToken(): Promise<string | null> {
  try {
    const store = await cookies();
    return store.get(SESSION_COOKIE)?.value ?? null;
  } catch {
    return null;
  }
}

/**
 * Resolves a raw session token against app_sessions + profiles (owner
 * connection). Rejects unknown, revoked, expired, or inactive-account sessions.
 */
export async function findSessionOnClient(client: PoolClient, token: string | null | undefined): Promise<SessionInfo> {
  if (!token) throw new DomainError("NOT_AUTHENTICATED", "Please sign in to continue.");
  const { rows } = await client.query<{
    profile_id: string;
    role: string;
    status: string;
    created_at: string | Date;
  }>(
    `select s.profile_id, p.role, p.status, s.created_at
       from public.app_sessions s
       join public.profiles p on p.id = s.profile_id
      where s.token_hash = $1
        and s.revoked_at is null
        and s.expires_at > now()
      limit 1`,
    [hashSessionToken(token)],
  );
  const row = rows[0];
  if (!row || row.status !== "active") {
    throw new DomainError("NOT_AUTHENTICATED", "Your session has expired. Please sign in again.");
  }
  return {
    profileId: row.profile_id,
    role: row.role,
    signedInAt: row.created_at instanceof Date ? row.created_at.toISOString() : new Date(row.created_at).toISOString(),
  };
}

/**
 * Resolves a raw session token and switches the current transaction to the
 * authenticated role + JWT claim context in a single round-trip. Rejects
 * unknown, revoked, expired, or inactive-account sessions.
 */
export async function applySessionContext(client: PoolClient, token: string | null | undefined): Promise<SessionInfo> {
  if (!token) throw new DomainError("NOT_AUTHENTICATED", "Please sign in to continue.");
  const { rows } = await client.query<{
    profile_id: string;
    role: string;
    status: string;
    created_at: string | Date;
  }>(
    `select set_config('role', 'authenticated', true) as role_set,
            set_config('request.jwt.claim.sub', s.profile_id::text, true) as sub_set,
            set_config('request.jwt.claims', json_build_object('sub', s.profile_id, 'role', 'authenticated')::text, true) as claims_set,
            s.profile_id, p.role, p.status, s.created_at
       from public.app_sessions s
       join public.profiles p on p.id = s.profile_id
      where s.token_hash = $1
        and s.revoked_at is null
        and s.expires_at > now()
      limit 1`,
    [hashSessionToken(token)],
  );
  const row = rows[0];
  if (!row || row.status !== "active") {
    throw new DomainError("NOT_AUTHENTICATED", "Your session has expired. Please sign in again.");
  }
  return {
    profileId: row.profile_id,
    role: row.role,
    signedInAt: row.created_at instanceof Date ? row.created_at.toISOString() : new Date(row.created_at).toISOString(),
  };
}

/** Switches the current transaction to the authenticated role + JWT claim context (one round-trip). */
export async function applyUserContext(client: PoolClient, profileId: string): Promise<void> {
  await client.query(
    `select set_config('role', 'authenticated', true),
            set_config('request.jwt.claim.sub', $1, true),
            set_config('request.jwt.claims', $2, true)`,
    [profileId, JSON.stringify({ sub: profileId, role: "authenticated" })],
  );
}

/**
 * Runs `fn` in one transaction/connection, resolving the session and applying
 * RLS + SECURITY DEFINER authorization as the signed-in profile.
 */
export async function withSessionContext<T>(
  token: string | null,
  fn: (client: PoolClient, session: SessionInfo) => Promise<T>,
): Promise<T> {
  if (!token) throw new DomainError("NOT_AUTHENTICATED", "Please sign in to continue.");
  return withServiceDb(async (client) => {
    await client.query("begin");
    try {
      const session = await applySessionContext(client, token);
      const result = await fn(client, session);
      await client.query("commit");
      return result;
    } catch (error) {
      await client.query("rollback").catch(() => {});
      throw error;
    }
  });
}
