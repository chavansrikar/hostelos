import { withServiceRoleContext } from "@/lib/db/client";
import { DomainError } from "@/lib/domain/errors";
import { parseIntegrationQuery, withIntegration } from "@/lib/integration/http";
import { integrationStudentsQuerySchema, searchParamsToObject } from "@/lib/integration/validation";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface StudentsResult {
  items: Record<string, unknown>[];
  total: number;
  limit: number;
  offset: number;
}

/** GET /api/v1/integration/students — read-only student export. */
export async function GET(request: Request) {
  return withIntegration(request, async () => {
    const url = new URL(request.url);
    const query = parseIntegrationQuery(integrationStudentsQuerySchema, searchParamsToObject(url));
    const result = await withServiceRoleContext(async (client) => {
      const { rows } = await client.query<{ data: StudentsResult }>(
        "select public.integration_students($1, $2, $3, $4, $5) as data",
        [
          query.q ?? null,
          query.hostelId ?? null,
          query.status ?? null,
          query.limit,
          query.offset,
        ],
      );
      return rows[0]?.data;
    });
    if (!result) throw new DomainError("INTERNAL", "Student export returned no data.");
    return {
      data: result.items,
      pagination: { total: result.total, limit: result.limit, offset: result.offset },
    };
  });
}
