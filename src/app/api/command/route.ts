import { NextResponse } from "next/server";
import { DomainError } from "@/lib/domain/errors";
import { withServiceDb } from "@/lib/db/client";
import { hashPassword } from "@/lib/db/auth";
import { errorResponse, jsonOk, readJson } from "@/lib/db/http";
import { applySessionContext, applyUserContext, readSessionToken } from "@/lib/db/session";
import { loadSnapshotFromClient } from "@/lib/db/snapshot";
import { executeCommand, parseCommand, sanitizeClientIds, type ProvisionAction } from "@/lib/db/commands-server";
import { RATE_LIMITS, consumeRateLimit, hashRateLimitKey, rateLimitedBody, retryAfterSeconds } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store" } as const;

function initialUserPassword(): string {
  const configured = process.env.INITIAL_USER_PASSWORD;
  return configured && configured.trim().length > 0 ? configured : "demo1234";
}

async function provisionLogin(client: Parameters<typeof applyUserContext>[0], actions: ProvisionAction[]) {
  if (actions.length === 0) return;
  const { hash, salt } = hashPassword(initialUserPassword());
  for (const action of actions) {
    await client.query(
      `insert into public.app_users
         (profile_id, password_hash, password_salt, password_algo, must_change_password, failed_attempts, locked_until)
       values ($1, $2, $3, 'scrypt', false, 0, null)
       on conflict (profile_id) do update
         set password_hash = excluded.password_hash,
             password_salt = excluded.password_salt,
             password_algo = 'scrypt',
             failed_attempts = 0,
             locked_until = null,
             updated_at = now()`,
      [action.profileId, hash, salt],
    );
  }
}

export async function POST(request: Request) {
  try {
    const token = await readSessionToken();
    if (!token) throw new DomainError("NOT_AUTHENTICATED", "Please sign in to continue.");

    const limit = await consumeRateLimit(
      `command:${hashRateLimitKey(token)}`,
      RATE_LIMITS.commandPerSession.limit,
      RATE_LIMITS.commandPerSession.windowSeconds,
    );
    if (!limit.allowed) {
      return NextResponse.json(rateLimitedBody("Too many changes at once. Please wait a moment and try again."), {
        status: 429,
        headers: { ...NO_STORE, "Retry-After": String(retryAfterSeconds(limit)) },
      });
    }

    const body = await readJson(request);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new DomainError("VALIDATION", "Request body must be a JSON object.");
    }
    const record = body as Record<string, unknown>;
    const command = parseCommand(record.command);
    const clientIds = sanitizeClientIds(record.clientIds);

    const db = await withServiceDb(async (client) => {
      await client.query("begin");
      try {
        const session = await applySessionContext(client, token);
        const outcome = await executeCommand(client, session.profileId, command, clientIds);

        // Provision/reset login credentials as the owner connection in the same
        // transaction so a created warden/student can sign in immediately.
        if (outcome.provision.length > 0) {
          await client.query("reset role");
          await provisionLogin(client, outcome.provision);
        }

        await applyUserContext(client, session.profileId);
        const snapshot = await loadSnapshotFromClient(client);
        await client.query("commit");
        return snapshot;
      } catch (error) {
        await client.query("rollback").catch(() => {});
        throw error;
      }
    });

    return jsonOk({ backend: "neon", demoData: true, db });
  } catch (error) {
    // Pass the raw error: transient database failures must map to 503 + Retry-After.
    return errorResponse(error);
  }
}
