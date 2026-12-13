import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Cpu, SlidersHorizontal, Wifi, WifiOff } from "lucide-react";
import { canAccessCategory, requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { listAuthorizedNodes } from "@/lib/iot/queries";
import {
  DEMO_CATEGORIES,
  DEMO_PARAMETERS,
  isDemoMode,
} from "@/lib/demo/mock-store";
import { StatCard } from "@/components/ui/StatCard";
import { NodeStatusBadge } from "@/components/ui/StatusBadge";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import type { Category, NodeParameter } from "@/types/database";

export default async function CategoryDetailPage({
  params,
}: {
  params: Promise<{ categoryId: string }>;
}) {
  const ctx = await requirePageAuth();
  const { categoryId } = await params;

  const allowed = isDemoMode()
    ? true
    : await canAccessCategory(ctx.userId, ctx.profile.role, categoryId);
  if (!allowed) {
    notFound();
  }

  const category = isDemoMode()
    ? DEMO_CATEGORIES.find((c) => c.id === categoryId) ?? null
    : (
        await createAdminClient()
          .from("categories")
          .select("*")
          .eq("id", categoryId)
          .is("deleted_at", null)
          .maybeSingle<Category>()
      ).data;

  if (!category) {
    notFound();
  }

  const nodes = await listAuthorizedNodes(ctx.userId, ctx.profile.role, categoryId);
  const nodeIds = nodes.map((n) => n.id);

  let parameters: NodeParameter[] = [];

  if (isDemoMode()) {
    parameters = DEMO_PARAMETERS.filter((p) => nodeIds.includes(p.node_id));
  } else if (nodeIds.length > 0) {
    const admin = createAdminClient();
    const { data: paramData } = await admin
      .from("node_parameters")
      .select("*")
      .in("node_id", nodeIds)
      .eq("is_active", true)
      .returns<NodeParameter[]>();
    parameters = paramData ?? [];
  }

  const onlineCount = nodes.filter((n) => n.status === "online").length;
  const offlineCount = nodes.filter((n) => n.status === "offline").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div
            className="h-12 w-12 rounded-xl flex items-center justify-center border border-[#E5E7EB] shrink-0"
            style={{ backgroundColor: `${category.color}15`, color: category.color }}
          >
            <CategoryIcon icon={category.icon} className="h-6 w-6" />
          </div>
          <div>
            <Link
              href="/dashboard/categories"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#64748B] hover:text-[#111827]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> All Categories
            </Link>
            <h1 className="text-2xl font-bold tracking-tight text-[#111827]">{category.name}</h1>
            <p className="text-sm text-[#64748B]">{category.description}</p>
            {Array.isArray(category.default_sensors) && category.default_sensors.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-[#64748B]">Sensors:</span>
                {category.default_sensors.map((sensor) => (
                  <span
                    key={sensor}
                    className="rounded-md border border-[#E5E7EB] bg-white px-2 py-0.5 text-[11px] font-medium text-[#111827]"
                  >
                    {sensor}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Nodes"
          value={nodes.length}
          icon={<Cpu className="h-5 w-5" />}
          tone="primary"
        />
        <StatCard
          label="Online Nodes"
          value={onlineCount}
          icon={<Wifi className="h-5 w-5" />}
          tone="success"
        />
        <StatCard
          label="Offline Nodes"
          value={offlineCount}
          icon={<WifiOff className="h-5 w-5" />}
          tone={offlineCount > 0 ? "warning" : "default"}
        />
        <StatCard
          label="Configured Parameters"
          value={parameters.length}
          icon={<SlidersHorizontal className="h-5 w-5" />}
        />
      </div>

      {/* Node List */}
      <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs">
        <h2 className="text-sm font-semibold text-[#111827] mb-4">Category Nodes</h2>
        {nodes.length === 0 ? (
          <p className="text-sm text-[#64748B]">No nodes registered in this category yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-xs text-[#64748B]">
                  <th className="py-2.5 font-medium">Node ID</th>
                  <th className="py-2.5 font-medium">Name</th>
                  <th className="py-2.5 font-medium">Location</th>
                  <th className="py-2.5 font-medium">Status</th>
                  <th className="py-2.5 font-medium">Last Reading</th>
                  <th className="py-2.5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {nodes.map((node) => (
                  <tr key={node.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 font-mono text-xs font-semibold text-[#2563EB]">
                      {node.node_code}
                    </td>
                    <td className="py-3 font-medium text-[#111827]">{node.name}</td>
                    <td className="py-3 text-xs text-[#64748B]">{node.location || "—"}</td>
                    <td className="py-3">
                      <NodeStatusBadge status={node.status} />
                    </td>
                    <td className="py-3 text-xs text-[#64748B]">
                      {node.last_reading_at
                        ? new Date(node.last_reading_at).toLocaleString()
                        : "Never"}
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <Link
                          href={`/dashboard/nodes/${node.id}`}
                          className="inline-flex items-center rounded-lg bg-[#2563EB]/10 px-3 py-1.5 text-xs font-semibold text-[#2563EB] hover:bg-[#2563EB] hover:text-white transition"
                        >
                          Open Node →
                        </Link>
                        <Link
                          href={`/dashboard/nodes/${node.id}/api`}
                          className="inline-flex items-center rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#64748B] hover:border-[#2563EB] hover:text-[#2563EB] transition"
                        >
                          API
                        </Link>
                        <Link
                          href={`/dashboard/nodes/${node.id}/code`}
                          className="inline-flex items-center rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#64748B] hover:border-[#2563EB] hover:text-[#2563EB] transition"
                        >
                          Code &amp; Docs
                        </Link>
                        <Link
                          href={`/dashboard/nodes/${node.id}/analytics`}
                          className="inline-flex items-center rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#64748B] hover:border-[#2563EB] hover:text-[#2563EB] transition"
                        >
                          Analytics
                        </Link>
                      </div>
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
