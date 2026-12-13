import { revalidatePath } from "next/cache";
import { recordAuditLog, requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { DEMO_CATEGORIES, DEMO_NODES, DEMO_USERS, isDemoMode } from "@/lib/demo/mock-store";
import type { Category, NodeRecord, Profile } from "@/types/database";

export default async function AdminPermissionsPage() {
  await requirePageAuth(["super_admin"]);

  let users: Profile[] | null = null;
  let categories: Category[] | null = null;
  let nodes: NodeRecord[] | null = null;
  let nodePerms: unknown[] | null = null;
  let catPerms: unknown[] | null = null;

  if (isDemoMode()) {
    users = DEMO_USERS.filter((u) => u.role !== "super_admin");
    categories = DEMO_CATEGORIES;
    nodes = DEMO_NODES;
    nodePerms = [{ id: "demo-np-1" }];
    catPerms = [{ id: "demo-cp-1" }];
  } else {
    const admin = createAdminClient();
    const [
      { data: uData },
      { data: cData },
      { data: nData },
      { data: npData },
      { data: cpData },
    ] = await Promise.all([
      admin.from("profiles").select("*").neq("role", "super_admin").order("email").returns<Profile[]>(),
      admin.from("categories").select("*").is("deleted_at", null).order("name").returns<Category[]>(),
      admin.from("nodes").select("*").is("deleted_at", null).order("node_code").returns<NodeRecord[]>(),
      admin.from("user_node_permissions").select("*"),
      admin.from("user_category_permissions").select("*"),
    ]);
    users = uData;
    categories = cData;
    nodes = nData;
    nodePerms = npData;
    catPerms = cpData;
  }

  async function grantCategoryPermissionAction(formData: FormData) {
    "use server";
    const actor = await requirePageAuth(["super_admin"]);
    const userId = String(formData.get("user_id") || "");
    const categoryId = String(formData.get("category_id") || "");
    const canManage = formData.get("can_manage") === "on";
    if (!userId || !categoryId) return;

    const db = createAdminClient();
    await db.from("user_category_permissions").upsert(
      {
        user_id: userId,
        category_id: categoryId,
        can_manage: canManage,
        granted_by: actor.userId,
      },
      { onConflict: "user_id,category_id" }
    );

    await recordAuditLog({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.profile.role,
      action: "CATEGORY_PERMISSION_GRANTED",
      targetType: "user_category_permission",
      targetId: `${userId}:${categoryId}`,
      details: { canManage },
    });

    revalidatePath("/dashboard/admin/permissions");
  }

  async function grantNodePermissionAction(formData: FormData) {
    "use server";
    const actor = await requirePageAuth(["super_admin"]);
    const userId = String(formData.get("user_id") || "");
    const nodeId = String(formData.get("node_id") || "");
    const canView = formData.get("can_view") === "on";
    const canConfigure = formData.get("can_configure") === "on";
    const canViewDocs = formData.get("can_view_docs") === "on";
    const canRevealReadKey = formData.get("can_reveal_read_key") === "on";
    const canRevealWriteKey = formData.get("can_reveal_write_key") === "on";
    if (!userId || !nodeId) return;

    const db = createAdminClient();
    await db.from("user_node_permissions").upsert(
      {
        user_id: userId,
        node_id: nodeId,
        can_view: canView,
        can_configure: canConfigure,
        can_view_docs: canViewDocs,
        can_reveal_read_key: canRevealReadKey,
        can_reveal_write_key: canRevealWriteKey,
        granted_by: actor.userId,
      },
      { onConflict: "user_id,node_id" }
    );

    await recordAuditLog({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.profile.role,
      action: "NODE_PERMISSION_GRANTED",
      targetType: "user_node_permission",
      targetId: `${userId}:${nodeId}`,
      details: { canView, canConfigure, canViewDocs, canRevealReadKey, canRevealWriteKey },
    });

    revalidatePath("/dashboard/admin/permissions");
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#111827]">
          Access &amp; Credential Permissions
        </h1>
        <p className="mt-1 text-sm text-[#64748B]">
          Grant category-level or node-level access and explicit developer credential reveal rights.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          action={grantCategoryPermissionAction}
          className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs space-y-4"
        >
          <h2 className="text-sm font-semibold text-[#111827]">Assign Category Access</h2>
          <div className="space-y-3">
            <select
              name="user_id"
              required
              className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm bg-white"
            >
              <option value="">Select user...</option>
              {(users ?? []).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.email} ({u.role})
                </option>
              ))}
            </select>
            <select
              name="category_id"
              required
              className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm bg-white"
            >
              <option value="">Select category...</option>
              {(categories ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-xs text-[#111827]">
              <input type="checkbox" name="can_manage" className="h-4 w-4 rounded" />
              Allow category management (Admin role)
            </label>
          </div>
          <button
            type="submit"
            className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
          >
            Grant Category Access
          </button>
        </form>

        <form
          action={grantNodePermissionAction}
          className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs space-y-4"
        >
          <h2 className="text-sm font-semibold text-[#111827]">Assign Node &amp; Credential Access</h2>
          <div className="space-y-3">
            <select
              name="user_id"
              required
              className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm bg-white"
            >
              <option value="">Select user...</option>
              {(users ?? []).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.email} ({u.role})
                </option>
              ))}
            </select>
            <select
              name="node_id"
              required
              className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm bg-white"
            >
              <option value="">Select node...</option>
              {(nodes ?? []).map((n) => (
                <option key={n.id} value={n.id}>
                  {n.node_code} — {n.name}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2 text-xs text-[#111827]">
              <label className="flex items-center gap-2">
                <input type="checkbox" name="can_view" defaultChecked className="h-4 w-4 rounded" />
                View Telemetry
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" name="can_view_docs" defaultChecked className="h-4 w-4 rounded" />
                View API &amp; Docs
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" name="can_configure" className="h-4 w-4 rounded" />
                Configure / Sync
              </label>
              <label className="flex items-center gap-2 text-[#D97706]">
                <input type="checkbox" name="can_reveal_read_key" className="h-4 w-4 rounded" />
                Reveal Read Key
              </label>
              <label className="flex items-center gap-2 text-[#DC2626]">
                <input type="checkbox" name="can_reveal_write_key" className="h-4 w-4 rounded" />
                Reveal Write Key
              </label>
            </div>
          </div>
          <button
            type="submit"
            className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
          >
            Save Node Permissions
          </button>
        </form>
      </div>

      <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs">
        <h2 className="text-sm font-semibold text-[#111827] mb-3">
          Active Grants ({(catPerms?.length ?? 0) + (nodePerms?.length ?? 0)})
        </h2>
        <p className="text-xs text-[#64748B]">
          Category grants: {catPerms?.length ?? 0} · Node-specific grants: {nodePerms?.length ?? 0}
        </p>
      </div>
    </div>
  );
}
