import { SESSION_COOKIE, hashSessionToken, sessionCookieOptions } from "@/lib/db/auth";
import { withServiceDb } from "@/lib/db/client";
import { jsonOk } from "@/lib/db/http";
import { readSessionToken } from "@/lib/db/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST() {
  const token = await readSessionToken();
  if (token) {
    try {
      await withServiceDb((client) =>
        client.query(
          "update public.app_sessions set revoked_at = now() where token_hash = $1 and revoked_at is null",
          [hashSessionToken(token)],
        ),
      );
    } catch {
      // Best-effort revocation; the cookie is cleared regardless.
    }
  }
  const response = jsonOk({ backend: "neon", demoData: true });
  response.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions(0), maxAge: 0 });
  return response;
}
