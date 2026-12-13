import { NextRequest } from "next/server";
import { z } from "zod";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getAuthenticatedContext, getEffectiveNodePermissions, recordAuditLog } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { decryptCredential } from "@/lib/crypto/credentials";
import { apiError, apiSuccess } from "@/lib/api/response";

const schema = z.object({
  credentialType: z.enum(["thingspeak_read_key", "thingspeak_write_key"]),
  password: z.string().min(1, "Password re-authentication is required."),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ nodeId: string }> }
) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) return apiError("Authentication required.", 401, "UNAUTHORIZED");

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("Invalid JSON payload.", 400, "VALIDATION_ERROR");
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return apiError(parsed.error.issues[0]?.message || "Invalid input.", 400, "VALIDATION_ERROR");
  }

  const { nodeId } = await context.params;
  const perms = await getEffectiveNodePermissions(ctx.userId, ctx.profile.role, nodeId);

  const isRead = parsed.data.credentialType === "thingspeak_read_key";
  const allowed =
    ctx.profile.role === "super_admin" ||
    (isRead ? perms.canRevealReadKey : perms.canRevealWriteKey);

  if (!allowed) {
    await recordAuditLog({
      actorId: ctx.userId,
      actorEmail: ctx.email,
      actorRole: ctx.profile.role,
      action: "CREDENTIAL_REVEAL_DENIED",
      targetType: "node",
      targetId: nodeId,
      details: { credential_type: parsed.data.credentialType },
    });
    return apiError("You do not have explicit permission to reveal this credential.", 403, "FORBIDDEN");
  }

  // Re-authenticate user password with Supabase Auth
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return apiError("Server configuration error.", 500, "INTERNAL_ERROR");

  const authCheckClient = createSupabaseClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: reauthErr } = await authCheckClient.auth.signInWithPassword({
    email: ctx.email,
    password: parsed.data.password,
  });

  if (reauthErr) {
    await recordAuditLog({
      actorId: ctx.userId,
      actorEmail: ctx.email,
      actorRole: ctx.profile.role,
      action: "CREDENTIAL_REAUTH_FAILED",
      targetType: "node",
      targetId: nodeId,
      details: { credential_type: parsed.data.credentialType },
    });
    return apiError("Re-authentication failed. Invalid password.", 401, "REAUTH_FAILED");
  }

  const admin = createAdminClient();
  const { data: cred } = await admin
    .from("encrypted_api_credentials")
    .select("ciphertext, iv, auth_tag")
    .eq("node_id", nodeId)
    .eq("credential_type", parsed.data.credentialType)
    .maybeSingle();

  if (!cred) {
    return apiError("Credential is not configured for this node.", 404, "NOT_FOUND");
  }

  const plaintext = decryptCredential(cred.ciphertext, cred.iv, cred.auth_tag);

  await recordAuditLog({
    actorId: ctx.userId,
    actorEmail: ctx.email,
    actorRole: ctx.profile.role,
    action: "CREDENTIAL_REVEALED",
    targetType: "node",
    targetId: nodeId,
    details: { credential_type: parsed.data.credentialType },
  });

  return apiSuccess({
    credentialType: parsed.data.credentialType,
    value: plaintext,
  });
}
