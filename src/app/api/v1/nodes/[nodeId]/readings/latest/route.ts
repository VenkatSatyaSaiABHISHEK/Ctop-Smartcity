import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { authenticateV1Request, resolveAuthorizedNode } from "@/lib/api/v1-auth";
import { apiError, apiSuccess } from "@/lib/api/response";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ nodeId: string }> }
) {
  const auth = await authenticateV1Request(request);
  if (auth.error) return auth.error;

  const { nodeId } = await context.params;
  const resolved = await resolveAuthorizedNode(nodeId, auth.ctx.userId, auth.ctx.profile.role);
  if (resolved.error) return resolved.error;

  const { node } = resolved;
  const admin = createAdminClient();
  const { data: latest, error } = await admin
    .from("node_readings")
    .select("recorded_at, ingested_at, values")
    .eq("node_id", node.id)
    .order("recorded_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    return apiError("Failed to fetch latest reading.", 500, "INTERNAL_ERROR", auth.rateHeaders);
  }

  return apiSuccess(
    {
      node_id: node.node_code,
      category: node.category?.slug ?? null,
      timestamp: latest?.recorded_at ?? null,
      ingested_at: latest?.ingested_at ?? null,
      data: latest?.values ?? {},
    },
    200,
    auth.rateHeaders
  );
}
