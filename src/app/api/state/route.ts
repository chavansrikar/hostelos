import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/db/auth";
import { withDbRetry } from "@/lib/db/client";
import { errorResponse, jsonOk, toDomainError } from "@/lib/db/http";
import { readSessionToken, withSessionContext } from "@/lib/db/session";
import { loadSnapshotFromClient } from "@/lib/db/snapshot";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Signed-in snapshot: one round-trip, scoped by RLS to the session profile.
 * Read-only, so transient connection failures are retried with backoff; if
 * they persist, the raw error is passed through so errorResponse emits 503 +
 * Retry-After (a client can safely refetch).
 */
export async function GET() {
  const token = await readSessionToken();
  if (!token) {
    return jsonOk({ backend: "neon", demoData: true, profileId: null, db: null, session: null });
  }
  try {
    const result = await withDbRetry(() =>
      withSessionContext(token, async (client, session) => ({
        session,
        db: await loadSnapshotFromClient(client),
      })),
    );
    return jsonOk({
      backend: "neon",
      demoData: true,
      profileId: result.session.profileId,
      role: result.session.role,
      db: result.db,
      session: { profileId: result.session.profileId, signedInAt: result.session.signedInAt },
    });
  } catch (error) {
    const domain = toDomainError(error);
    if (domain.code === "NOT_AUTHENTICATED") {
      const response = jsonOk({ backend: "neon", demoData: true, profileId: null, db: null, session: null });
      response.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions(0), maxAge: 0 });
      return response;
    }
    return errorResponse(error);
  }
}
