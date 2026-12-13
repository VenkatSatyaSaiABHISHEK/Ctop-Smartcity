import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { authenticateV1Request, resolveAuthorizedNode } from "@/lib/api/v1-auth";
import { apiSuccess } from "@/lib/api/response";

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
  const { data: parameters } = await admin
    .from("node_parameters")
    .select("field_key, parameter_key, display_name, unit, data_type, min_value, max_value, display_order")
    .eq("node_id", node.id)
    .eq("is_active", true)
    .order("display_order", { ascending: true });

  return apiSuccess(
    {
      node: {
        id: node.id,
        node_id: node.node_code,
        name: node.name,
        category: node.category ?? null,
        location: node.location,
        description: node.description,
        hardware_type: node.hardware_type,
        data_source: node.data_source,
        expected_interval_seconds: node.expected_interval_seconds,
        dashboard_url: node.dashboard_url,
        status: node.status,
        is_enabled: node.is_enabled,
        last_reading_at: node.last_reading_at,
        last_sync_at: node.last_sync_at,
        parameters: parameters ?? [],
      },
    },
    200,
    auth.rateHeaders
  );
}
