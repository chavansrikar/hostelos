import { withServiceRoleContext } from "@/lib/db/client";
import { withIntegration } from "@/lib/integration/http";
import { DomainError } from "@/lib/domain/errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** GET /api/v1/integration/summary — read-only aggregate metrics. */
export async function GET(request: Request) {
  return withIntegration(request, async () => {
    const summary = await withServiceRoleContext(async (client) => {
      const { rows } = await client.query<{ data: Record<string, unknown> }>(
        "select public.integration_summary() as data",
      );
      return rows[0]?.data;
    });
    if (!summary) throw new DomainError("INTERNAL", "Summary returned no data.");
    return { data: summary };
  });
}
