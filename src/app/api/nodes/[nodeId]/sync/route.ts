import { NextRequest } from "next/server";
import { getAuthenticatedContext, getEffectiveNodePermissions, recordAuditLog } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { syncNodeFromSource } from "@/lib/iot/sync";
import { apiError, apiSuccess } from "@/lib/api/response";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ nodeId: string }> }
) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) return apiError("Authentication required.", 401, "UNAUTHORIZED");

  const { nodeId } = await context.params;
  const admin = createAdminClient();
  const { data: node } = await admin
    .from("nodes")
    .select("id, category_id, node_code")
    .eq("id", nodeId)
    .is("deleted_at", null)
    .maybeSingle();

  if (!node) return apiError("Node not found.", 404, "NOT_FOUND");

  const perms = await getEffectiveNodePermissions(ctx.userId, ctx.profile.role, node.id, node.category_id);
  if (!perms.canConfigure && ctx.profile.role !== "super_admin") {
    return apiError("You do not have permission to trigger sync for this node.", 403, "FORBIDDEN");
  }

  const fullBackfill = request.nextUrl.searchParams.get("full") === "1";
  const result = await syncNodeFromSource(node.id, fullBackfill ? 8000 : 100);
  await recordAuditLog({
    actorId: ctx.userId,
    actorEmail: ctx.email,
    actorRole: ctx.profile.role,
    action: "MANUAL_NODE_SYNC",
    targetType: "node",
    targetId: node.id,
    details: { node_code: node.node_code, ok: result.ok, inserted: result.insertedCount },
  });

  if (!result.ok) {
    return apiError(result.error || "Sync failed.", 502, "SYNC_FAILED");
  }

  return apiSuccess({ result });
}
