import { createAdminClient } from "@/lib/supabase/server";
import { DEMO_CATEGORIES, DEMO_NODES, isDemoMode } from "@/lib/demo/mock-store";
import { computeNodeStatus } from "@/lib/iot/status";
import type { Category, NodeRecord, UserRole } from "@/types/database";

export async function getAuthorizedCategoryIds(
  userId: string,
  role: UserRole
): Promise<string[] | null> {
  if (role === "super_admin" || role === "admin") return null; // null = unrestricted read access

  const admin = createAdminClient();
  const [{ data: catPerms }, { data: nodePerms }] = await Promise.all([
    admin.from("user_category_permissions").select("category_id").eq("user_id", userId),
    admin
      .from("user_node_permissions")
      .select("nodes!inner(category_id, deleted_at)")
      .eq("user_id", userId)
      .eq("can_view", true)
      .is("nodes.deleted_at", null),
  ]);

  const ids = new Set<string>();
  catPerms?.forEach((c) => ids.add(c.category_id));
  nodePerms?.forEach((n) => {
    const nodeObj = n.nodes as unknown as { category_id?: string };
    if (nodeObj?.category_id) ids.add(nodeObj.category_id);
  });

  return Array.from(ids);
}

export async function getAuthorizedNodeIds(
  userId: string,
  role: UserRole
): Promise<string[] | null> {
  if (role === "super_admin" || role === "admin") return null;

  const admin = createAdminClient();
  const [{ data: nodePerms }, { data: catPerms }] = await Promise.all([
    admin
      .from("user_node_permissions")
      .select("node_id")
      .eq("user_id", userId)
      .eq("can_view", true),
    admin.from("user_category_permissions").select("category_id").eq("user_id", userId),
  ]);

  const nodeIds = new Set<string>(nodePerms?.map((p) => p.node_id) ?? []);
  const catIds = catPerms?.map((p) => p.category_id) ?? [];

  if (catIds.length > 0) {
    const { data: catNodes } = await admin
      .from("nodes")
      .select("id")
      .in("category_id", catIds)
      .is("deleted_at", null);
    catNodes?.forEach((n) => nodeIds.add(n.id));
  }

  return Array.from(nodeIds);
}

export async function listAuthorizedCategories(
  userId: string,
  role: UserRole
): Promise<Category[]> {
  if (isDemoMode()) return DEMO_CATEGORIES;

  const allowedIds = await getAuthorizedCategoryIds(userId, role);
  if (allowedIds !== null && allowedIds.length === 0) return [];

  const admin = createAdminClient();
  let query = admin
    .from("categories")
    .select("*")
    .is("deleted_at", null)
    .order("name", { ascending: true });

  if (allowedIds !== null) {
    query = query.in("id", allowedIds);
  }

  const { data } = await query.returns<Category[]>();
  return data ?? [];
}

export async function listAuthorizedNodes(
  userId: string,
  role: UserRole,
  categoryId?: string
): Promise<NodeRecord[]> {
  if (isDemoMode()) {
    return categoryId ? DEMO_NODES.filter((n) => n.category_id === categoryId) : DEMO_NODES;
  }

  const allowedIds = await getAuthorizedNodeIds(userId, role);
  if (allowedIds !== null && allowedIds.length === 0) return [];

  const admin = createAdminClient();
  let query = admin
    .from("nodes")
    .select("*, category:categories(*)")
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (allowedIds !== null) {
    query = query.in("id", allowedIds);
  }
  if (categoryId) {
    query = query.eq("category_id", categoryId);
  }

  const { data } = await query.returns<NodeRecord[]>();
  return (data ?? []).map((n) => ({
    ...n,
    status: computeNodeStatus({
      isEnabled: n.is_enabled,
      lastReadingAt: n.last_reading_at,
      lastSyncError: n.last_sync_error,
      expectedIntervalSeconds: n.expected_interval_seconds,
    }),
  }));
}
