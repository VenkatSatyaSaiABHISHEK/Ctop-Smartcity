import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ArrowLeft } from "lucide-react";
import { recordAuditLog, requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { validateSafeExternalUrl } from "@/lib/security/url-validator";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { NodeStatusBadge } from "@/components/ui/StatusBadge";
import { CategorySettingsClient } from "@/components/admin/CategorySettingsClient";
import type { Category, NodeRecord } from "@/types/database";

export default async function AdminCategorySettingsPage({
  params,
}: {
  params: Promise<{ categoryId: string }>;
}) {
  await requirePageAuth(["super_admin"]);
  const { categoryId } = await params;

  const admin = createAdminClient();
  const [{ data: category }, { data: nodes }] = await Promise.all([
    admin
      .from("categories")
      .select("*")
      .eq("id", categoryId)
      .is("deleted_at", null)
      .maybeSingle<Category>(),
    admin
      .from("nodes")
      .select("*")
      .eq("category_id", categoryId)
      .is("deleted_at", null)
      .order("node_code", { ascending: true })
      .returns<NodeRecord[]>(),
  ]);

  if (!category) notFound();

  async function saveCategorySettingsAction(formData: FormData) {
    "use server";
    const actor = await requirePageAuth(["super_admin"]);
    const name = String(formData.get("name") || "").trim();
    const description = String(formData.get("description") || "").trim();
    const icon = String(formData.get("icon") || "cpu").trim();
    const color = String(formData.get("color") || "#2563EB").trim();
    const microcontroller = String(formData.get("microcontroller") || "").trim();
    const dashboardUrlRaw = String(formData.get("dashboard_url") || "").trim();
    const repoUrlRaw = String(formData.get("repo_url") || "").trim();
    let safeDashboardUrl: string | null = null;
    if (dashboardUrlRaw) {
      const check = validateSafeExternalUrl(dashboardUrlRaw);
      if (check.valid) safeDashboardUrl = check.url;
    }
    let safeRepoUrl: string | null = null;
    if (repoUrlRaw) {
      const check = validateSafeExternalUrl(repoUrlRaw);
      if (check.valid) safeRepoUrl = check.url;
    }
    let sensors: string[] = [];
    try {
      const parsed = JSON.parse(String(formData.get("sensors_json") || "[]"));
      if (Array.isArray(parsed)) sensors = parsed.map(String);
    } catch {
      sensors = [];
    }

    const db = createAdminClient();
    await db
      .from("categories")
      .update({
        name: name || category?.name,
        description,
        icon,
        color,
        microcontroller,
        dashboard_url: safeDashboardUrl,
        repo_url: safeRepoUrl,
        sensors,
      })
      .eq("id", categoryId);

    await recordAuditLog({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.profile.role,
      action: "CATEGORY_UPDATED",
      targetType: "category",
      targetId: categoryId,
      details: { name, microcontroller, sensorsCount: sensors.length },
    });

    revalidatePath(`/dashboard/admin/categories/${categoryId}`);
    revalidatePath("/dashboard/admin/categories");
    redirect(`/dashboard/admin/categories/${categoryId}`);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3">
        <div
          className="h-12 w-12 rounded-xl flex items-center justify-center border border-[#E5E7EB] shrink-0"
          style={{ backgroundColor: `${category.color}18`, color: category.color }}
        >
          <CategoryIcon icon={category.icon} className="h-6 w-6" />
        </div>
        <div>
          <Link
            href="/dashboard/admin/categories"
            className="inline-flex items-center gap-1 text-xs font-medium text-[#64748B] hover:text-[#111827]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Manage Categories
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-[#111827]">
            {category.name} — Settings
          </h1>
          <p className="text-xs font-mono text-[#64748B]">{category.slug}</p>
        </div>
      </div>

      <CategorySettingsClient category={category} saveAction={saveCategorySettingsAction} />

      {/* Nodes in this Category */}
      <div className="rounded-xl border border-[#E5E7EB] bg-white p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#111827]">
            Nodes in {category.name} ({nodes?.length ?? 0})
          </h2>
          <Link
            href="/dashboard/admin/nodes"
            className="text-xs font-semibold text-[#2563EB] hover:underline"
          >
            + Add Node
          </Link>
        </div>

        {(nodes ?? []).length === 0 ? (
          <p className="text-xs text-[#64748B]">No nodes registered in this category yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-[#64748B]">
                  <th className="py-2 font-medium">Node ID</th>
                  <th className="py-2 font-medium">Name</th>
                  <th className="py-2 font-medium">Location</th>
                  <th className="py-2 font-medium">Status</th>
                  <th className="py-2 font-medium text-right">Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {(nodes ?? []).map((n) => (
                  <tr key={n.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-2.5 font-mono font-semibold text-[#2563EB]">{n.node_code}</td>
                    <td className="py-2.5 font-medium text-[#111827]">{n.name}</td>
                    <td className="py-2.5 text-[#64748B]">{n.location || "—"}</td>
                    <td className="py-2.5">
                      <NodeStatusBadge status={n.status} />
                    </td>
                    <td className="py-2.5 text-right">
                      <Link
                        href={`/dashboard/nodes/${n.id}/settings`}
                        className="text-[#2563EB] font-medium hover:underline"
                      >
                        Node Settings →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
