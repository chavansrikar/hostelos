import { withServiceRoleContext } from "@/lib/db/client";
import { DomainError } from "@/lib/domain/errors";
import { parseIntegrationQuery, withIntegration } from "@/lib/integration/http";
import { integrationRequestsQuerySchema, searchParamsToObject } from "@/lib/integration/validation";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface RequestsResult {
  items: Record<string, unknown>[];
  total: number;
  limit: number;
  offset: number;
}

/** GET /api/v1/integration/requests — read-only exit request export. */
export async function GET(request: Request) {
  return withIntegration(request, async () => {
    const url = new URL(request.url);
    const query = parseIntegrationQuery(integrationRequestsQuerySchema, searchParamsToObject(url));
    const result = await withServiceRoleContext(async (client) => {
      const { rows } = await client.query<{ data: RequestsResult }>(
        "select public.integration_requests($1, $2, $3::timestamptz, $4::timestamptz, $5, $6) as data",
        [
          query.state ?? null,
          query.hostelId ?? null,
          query.from ?? null,
          query.to ?? null,
          query.limit,
          query.offset,
        ],
      );
      return rows[0]?.data;
    });
    if (!result) throw new DomainError("INTERNAL", "Request export returned no data.");
    return {
      data: result.items,
      pagination: { total: result.total, limit: result.limit, offset: result.offset },
    };
  });
}
