import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { authenticateV1Request } from "@/lib/api/v1-auth";
import { apiError, apiSuccess } from "@/lib/api/response";

export async function GET(request: NextRequest) {
  const auth = await authenticateV1Request(request);
  if (auth.error) return auth.error;

  const { ctx, rateHeaders } = auth;
  const admin = createAdminClient();

  if (ctx.profile.role === "super_admin") {
    const { data, error } = await admin
      .from("categories")
      .select("id, slug, name, description, icon, color, status, created_at")
      .is("deleted_at", null)
      .order("name", { ascending: true });

    if (error) return apiError("Failed to fetch categories.", 500, "INTERNAL_ERROR", rateHeaders);
    return apiSuccess({ categories: data ?? [] }, 200, rateHeaders);
  }

  const [{ data: catPerms }, { data: nodePerms }] = await Promise.all([
    admin.from("user_category_permissions").select("category_id").eq("user_id", ctx.userId),
    admin
      .from("user_node_permissions")
      .select("nodes!inner(category_id)")
      .eq("user_id", ctx.userId)
      .eq("can_view", true),
  ]);

  const ids = new Set<string>();
  catPerms?.forEach((p) => ids.add(p.category_id));
  nodePerms?.forEach((p) => {
    const n = p.nodes as unknown as { category_id?: string };
    if (n?.category_id) ids.add(n.category_id);
  });

  if (ids.size === 0) {
    return apiSuccess({ categories: [] }, 200, rateHeaders);
  }

  const { data, error } = await admin
    .from("categories")
    .select("id, slug, name, description, icon, color, status, created_at")
    .in("id", Array.from(ids))
    .is("deleted_at", null)
    .order("name", { ascending: true });

  if (error) return apiError("Failed to fetch categories.", 500, "INTERNAL_ERROR", rateHeaders);
  return apiSuccess({ categories: data ?? [] }, 200, rateHeaders);
}
