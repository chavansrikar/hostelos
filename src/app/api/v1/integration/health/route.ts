import { withServiceRoleContext } from "@/lib/db/client";
import { withIntegration } from "@/lib/integration/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Authenticated readiness probe for integration clients. */
export async function GET(request: Request) {
  return withIntegration(request, async ({ key }) => {
    await withServiceRoleContext((client) => client.query("select 1"));
    return {
      service: "hostelos",
      apiVersion: 1,
      keyLabel: key.label,
      backend: "neon",
      timestamp: new Date().toISOString(),
    };
  });
}
