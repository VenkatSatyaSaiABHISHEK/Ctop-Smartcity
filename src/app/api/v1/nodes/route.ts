import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { authenticateV1Request } from "@/lib/api/v1-auth";
import { apiError, apiSuccess } from "@/lib/api/response";

export async function GET(request: NextRequest) {
  const auth = await authenticateV1Request(request);
  if (auth.error) return auth.error;

  const { ctx, rateHeaders } = auth;
  const searchParams = request.nextUrl.searchParams;
  const categorySlug = searchParams.get("category");
  const limit = Math.min(Math.max(Number(searchParams.get("limit") || 50), 1), 100);
  const offset = Math.max(Number(searchParams.get("offset") || 0), 0);

  const admin = createAdminClient();

  let allowedNodeIds: string[] | null = null;
  if (ctx.profile.role !== "super_admin") {
    const [{ data: nodePerms }, { data: catPerms }] = await Promise.all([
      admin
        .from("user_node_permissions")
        .select("node_id")
        .eq("user_id", ctx.userId)
        .eq("can_view", true),
      admin.from("user_category_permissions").select("category_id").eq("user_id", ctx.userId),
    ]);

    const nodeSet = new Set<string>(nodePerms?.map((p) => p.node_id) ?? []);
    const catIds = catPerms?.map((p) => p.category_id) ?? [];

    if (catIds.length > 0) {
      const { data: catNodes } = await admin
        .from("nodes")
        .select("id")
        .in("category_id", catIds)
        .is("deleted_at", null);
      catNodes?.forEach((n) => nodeSet.add(n.id));
    }

    allowedNodeIds = Array.from(nodeSet);
    if (allowedNodeIds.length === 0) {
      return apiSuccess({ nodes: [], pagination: { limit, offset, total: 0 } }, 200, rateHeaders);
    }
  }

  let query = admin
    .from("nodes")
    .select(
      "id, node_code, name, location, description, hardware_type, data_source, expected_interval_seconds, dashboard_url, status, is_enabled, last_reading_at, last_sync_at, category:categories(id, slug, name)",
      { count: "exact" }
    )
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (allowedNodeIds) {
    query = query.in("id", allowedNodeIds);
  }
  if (categorySlug) {
    query = query.eq("categories.slug", categorySlug);
  }

  const { data, count, error } = await query;
  if (error) {
    return apiError("Failed to fetch nodes.", 500, "INTERNAL_ERROR", rateHeaders);
  }

  return apiSuccess(
    {
      nodes: data ?? [],
      pagination: { limit, offset, total: count ?? 0 },
    },
    200,
    rateHeaders
  );
}
