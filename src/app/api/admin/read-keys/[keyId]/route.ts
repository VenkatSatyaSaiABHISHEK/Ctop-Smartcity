import { NextRequest } from "next/server";
import { getAuthenticatedContext, recordAuditLog } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { apiError, apiSuccess } from "@/lib/api/response";

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ keyId: string }> }
) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) return apiError("Authentication required.", 401, "UNAUTHORIZED");
  if (ctx.profile.role !== "super_admin") return apiError("Forbidden.", 403, "FORBIDDEN");

  const { keyId } = await context.params;
  const admin = createAdminClient();

  const { data: existing, error: fetchErr } = await admin
    .from("node_read_api_keys")
    .select("id, node_id, label, key_prefix")
    .eq("id", keyId)
    .maybeSingle();

  if (fetchErr || !existing) {
    return apiError("Read API key not found.", 404, "NOT_FOUND");
  }

  const { error: updateErr } = await admin
    .from("node_read_api_keys")
    .update({ is_active: false, revoked_at: new Date().toISOString() })
    .eq("id", keyId);

  if (updateErr) {
    return apiError(updateErr.message, 500, "DB_ERROR");
  }

  await recordAuditLog({
    actorId: ctx.userId,
    actorEmail: ctx.email,
    actorRole: ctx.profile.role,
    action: "read_api_key.revoked",
    targetType: "node",
    targetId: existing.node_id,
    details: { key_id: existing.id, label: existing.label, key_prefix: existing.key_prefix },
  });

  return apiSuccess({ revoked: true, id: keyId });
}
