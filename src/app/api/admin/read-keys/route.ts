import { NextRequest } from "next/server";
import { z } from "zod";
import { getAuthenticatedContext, recordAuditLog } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { apiError, apiSuccess } from "@/lib/api/response";
import {
  decryptReadApiKey,
  generateReadApiKeyPayload,
  type NodeReadApiKeyRecord,
} from "@/lib/api/read-keys";
import { isDemoMode } from "@/lib/demo/mock-store";

const createKeySchema = z.object({
  nodeId: z.string().min(1, "Node ID is required."),
  label: z.string().trim().min(1).max(80).optional(),
});

export async function GET(request: NextRequest) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) return apiError("Authentication required.", 401, "UNAUTHORIZED");
  if (ctx.profile.role !== "super_admin") return apiError("Forbidden.", 403, "FORBIDDEN");

  if (isDemoMode()) {
    return apiSuccess({ keys: [] });
  }

  const nodeId = request.nextUrl.searchParams.get("nodeId");
  const admin = createAdminClient();

  let query = admin
    .from("node_read_api_keys")
    .select("*, node:nodes(id, node_code, name, location)")
    .is("revoked_at", null)
    .eq("is_active", true)
    .order("created_at", { ascending: false });

  if (nodeId) {
    query = query.eq("node_id", nodeId);
  }

  const { data, error } = await query;
  if (error) {
    return apiError(error.message, 500, "DB_ERROR");
  }

  const keys = (data ?? []).map((row) => {
    const typed = row as NodeReadApiKeyRecord & {
      node: { id: string; node_code: string; name: string; location: string | null } | null;
    };
    let rawKey = "";
    try {
      rawKey = decryptReadApiKey(typed);
    } catch {
      rawKey = "";
    }
    return {
      id: typed.id,
      node_id: typed.node_id,
      node_code: typed.node?.node_code ?? "",
      node_name: typed.node?.name ?? "",
      location: typed.node?.location ?? null,
      label: typed.label,
      key_prefix: typed.key_prefix,
      raw_key: rawKey,
      last_used_at: typed.last_used_at,
      created_at: typed.created_at,
    };
  });

  return apiSuccess({ keys });
}

export async function POST(request: NextRequest) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) return apiError("Authentication required.", 401, "UNAUTHORIZED");
  if (ctx.profile.role !== "super_admin") return apiError("Forbidden.", 403, "FORBIDDEN");

  if (isDemoMode()) {
    return apiError("Connect Supabase to create persistent Read API keys.", 400, "DEMO_MODE");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("Invalid JSON body.", 400, "VALIDATION_ERROR");
  }

  const parsed = createKeySchema.safeParse(body);
  if (!parsed.success) {
    return apiError(parsed.error.issues[0]?.message || "Invalid request.", 400, "VALIDATION_ERROR");
  }

  const admin = createAdminClient();
  const { data: node, error: nodeErr } = await admin
    .from("nodes")
    .select("id, node_code, name, location")
    .eq("id", parsed.data.nodeId)
    .is("deleted_at", null)
    .maybeSingle();

  if (nodeErr || !node) {
    return apiError("Node not found.", 404, "NOT_FOUND");
  }

  const generated = generateReadApiKeyPayload();
  const label = parsed.data.label || "External Read Key";

  const { data: created, error: insertErr } = await admin
    .from("node_read_api_keys")
    .insert({
      node_id: node.id,
      label,
      key_hash: generated.keyHash,
      key_prefix: generated.keyPrefix,
      encrypted_key: generated.encryptedKey,
      iv: generated.iv,
      auth_tag: generated.authTag,
      created_by: ctx.userId,
    })
    .select("id, node_id, label, key_prefix, last_used_at, created_at")
    .single();

  if (insertErr || !created) {
    return apiError(insertErr?.message || "Failed to create Read API key.", 500, "DB_ERROR");
  }

  await recordAuditLog({
    actorId: ctx.userId,
    actorEmail: ctx.email,
    actorRole: ctx.profile.role,
    action: "read_api_key.created",
    targetType: "node",
    targetId: node.id,
    details: { node_code: node.node_code, label, key_prefix: generated.keyPrefix },
  });

  return apiSuccess(
    {
      key: {
        ...created,
        node_code: node.node_code,
        node_name: node.name,
        location: node.location,
        raw_key: generated.rawKey,
      },
    },
    201
  );
}
