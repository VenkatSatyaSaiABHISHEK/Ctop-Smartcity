import { NextRequest } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/server";
import { getAuthenticatedContext, getEffectiveNodePermissions } from "@/lib/auth/session";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { apiError } from "@/lib/api/response";
import type { NodeRecord, Profile } from "@/types/database";

export async function authenticateV1Request(request: NextRequest) {
  let ctx = await getAuthenticatedContext();

  // Also support Authorization: Bearer <jwt> for programmatic developer access
  if (!ctx) {
    const authHeader = request.headers.get("authorization");
    if (authHeader?.toLowerCase().startsWith("bearer ")) {
      const token = authHeader.slice(7).trim();
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
      const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

      if (url && anonKey && token) {
        const client = createSupabaseClient(url, anonKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const {
          data: { user },
        } = await client.auth.getUser(token);
        if (user) {
          const admin = createAdminClient();
          const { data: profile } = await admin
            .from("profiles")
            .select("*")
            .eq("id", user.id)
            .single<Profile>();
          if (profile && profile.status === "active") {
            ctx = {
              userId: user.id,
              email: user.email || profile.email,
              profile,
            };
          }
        }
      }
    }
  }

  if (!ctx) {
    return { error: apiError("Authentication required.", 401, "UNAUTHORIZED") };
  }

  const rl = checkRateLimit(`v1:${ctx.userId}`, 120, 60_000);
  const rateHeaders = {
    "X-RateLimit-Limit": String(rl.limit),
    "X-RateLimit-Remaining": String(rl.remaining),
    "X-RateLimit-Reset": String(Math.ceil(rl.resetAt / 1000)),
  };

  if (!rl.allowed) {
    return {
      error: apiError("Rate limit exceeded. Try again shortly.", 429, "RATE_LIMITED", rateHeaders),
    };
  }

  return { ctx, rateHeaders };
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function resolveAuthorizedNode(
  nodeIdOrCode: string,
  userId: string,
  role: Profile["role"]
) {
  const admin = createAdminClient();
  const isUuid = UUID_REGEX.test(nodeIdOrCode);

  const query = admin
    .from("nodes")
    .select("*, category:categories(id, slug, name, icon, color)")
    .is("deleted_at", null);

  const { data: node, error } = isUuid
    ? await query.eq("id", nodeIdOrCode).maybeSingle<NodeRecord>()
    : await query.eq("node_code", nodeIdOrCode.toUpperCase()).maybeSingle<NodeRecord>();

  if (error || !node) {
    return { error: apiError("Node not found.", 404, "NOT_FOUND") };
  }

  const perms = await getEffectiveNodePermissions(userId, role, node.id, node.category_id);
  if (!perms.canView) {
    return { error: apiError("You are not authorized to access this node.", 403, "FORBIDDEN") };
  }

  return { node, perms };
}
