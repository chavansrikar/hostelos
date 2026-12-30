import { NextResponse } from "next/server";
import { z } from "zod";
import { hasDatabase, withDbRetry, withServiceDb } from "@/lib/db/client";
import { errorResponse, jsonOk, readJson } from "@/lib/db/http";
import { readSessionToken, withSessionContext } from "@/lib/db/session";
import { DomainError } from "@/lib/domain/errors";
import {
  firstIssueError,
  siteUpdateDeleteSchema,
  siteUpdateSchema,
  updatesListQuerySchema,
} from "@/lib/issues/validation";
import type { SiteUpdate } from "@/lib/issues/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store" } as const;

function backendUnavailable(): NextResponse {
  return NextResponse.json(
    { ok: false, error: { code: "INTERNAL", message: "Website updates require the Neon backend." } },
    { status: 503, headers: NO_STORE },
  );
}

function neonMode(): boolean {
  return process.env.NEXT_PUBLIC_DATA_BACKEND === "neon";
}

function parseWithSchema<T>(schema: z.ZodType<T>, value: unknown): T {
  try {
    return schema.parse(value);
  } catch (error) {
    if (error instanceof z.ZodError) {
      const first = firstIssueError(error);
      throw new DomainError("VALIDATION", first.message, first.field);
    }
    throw error;
  }
}

/**
 * Public list of published website updates, or the full owner list with
 * drafts when `?scope=owner` is requested by the signed-in super admin.
 */
export async function GET(request: Request) {
  if (!neonMode()) return backendUnavailable();
  if (!hasDatabase()) return backendUnavailable();
  try {
    const url = new URL(request.url);
    const parsed = parseWithSchema(updatesListQuerySchema, {
      scope: url.searchParams.get("scope") || "public",
    });
    if (parsed.scope === "owner") {
      const token = await readSessionToken();
      if (!token) throw new DomainError("NOT_AUTHENTICATED", "Please sign in to continue.");
      const updates = await withDbRetry(() =>
        withSessionContext(token, async (client) => {
          const { rows } = await client.query<{ data: SiteUpdate[] }>(
            "select public.owner_list_site_updates() as data",
          );
          return rows[0]?.data ?? [];
        }),
      );
      return jsonOk({ updates });
    }
    const updates = await withDbRetry(() =>
      withServiceDb(async (client) => {
        const { rows } = await client.query<{ data: SiteUpdate[] }>(
          "select public.list_published_site_updates() as data",
        );
        return rows[0]?.data ?? [];
      }),
    );
    return jsonOk({ updates });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Owner-only create/update of a website update (audited in SQL). */
export async function POST(request: Request) {
  if (!neonMode()) return backendUnavailable();
  if (!hasDatabase()) return backendUnavailable();
  try {
    const input = parseWithSchema(siteUpdateSchema, await readJson(request));
    const token = await readSessionToken();
    if (!token) throw new DomainError("NOT_AUTHENTICATED", "Please sign in to continue.");
    const update = await withSessionContext(token, async (client) => {
      const { rows } = await client.query<{ data: SiteUpdate }>(
        "select public.owner_save_site_update($1::uuid, $2, $3, $4, $5, $6::uuid) as data",
        [input.id, input.title, input.body, input.kind, input.status, input.issueId],
      );
      return rows[0]?.data ?? null;
    });
    if (!update) throw new DomainError("INTERNAL", "Could not save the update.");
    return jsonOk({ update }, { status: input.id ? 200 : 201 });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Owner-only delete of a website update (audited in SQL). */
export async function DELETE(request: Request) {
  if (!neonMode()) return backendUnavailable();
  if (!hasDatabase()) return backendUnavailable();
  try {
    const url = new URL(request.url);
    const parsed = parseWithSchema(siteUpdateDeleteSchema, { id: url.searchParams.get("id") ?? "" });
    const token = await readSessionToken();
    if (!token) throw new DomainError("NOT_AUTHENTICATED", "Please sign in to continue.");
    await withSessionContext(token, async (client) => {
      await client.query("select public.owner_delete_site_update($1::uuid) as data", [parsed.id]);
    });
    return jsonOk({ deleted: parsed.id });
  } catch (error) {
    return errorResponse(error);
  }
}
