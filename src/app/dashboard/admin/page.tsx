import Link from "next/link";
import { Cpu, FolderKanban, KeyRound, ScrollText, ShieldAlert, Users, Wifi, WifiOff } from "lucide-react";
import { requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { StatCard } from "@/components/ui/StatCard";
import { formatISTDateTime } from "@/lib/format/datetime";
import {
  DEMO_AUDIT_LOGS,
  DEMO_CATEGORIES,
  DEMO_NODES,
  isDemoMode,
} from "@/lib/demo/mock-store";
import type { AuditLog } from "@/types/database";

export default async function AdminOverviewPage() {
  const ctx = await requirePageAuth(["super_admin"]);

  let totalUsers = 0;
  let activeUsers = 0;
  let totalCategories = 0;
  let nodeList: Array<{ id: string; status: string }> = [];
  let recentLogs: AuditLog[] = [];

  if (isDemoMode()) {
    totalUsers = 4;
    activeUsers = 4;
    totalCategories = DEMO_CATEGORIES.length;
    nodeList = DEMO_NODES;
    recentLogs = DEMO_AUDIT_LOGS;
  } else {
    const admin = createAdminClient();
    const [
      { count: uCount },
      { count: aCount },
      { count: cCount },
      { data: nodesData },
      { data: logsData },
    ] = await Promise.all([
      admin.from("profiles").select("id", { count: "exact", head: true }),
      admin.from("profiles").select("id", { count: "exact", head: true }).eq("status", "active"),
      admin.from("categories").select("id", { count: "exact", head: true }).is("deleted_at", null),
      admin.from("nodes").select("id, status").is("deleted_at", null),
      admin
        .from("audit_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(10)
        .returns<AuditLog[]>(),
    ]);
    totalUsers = uCount ?? 0;
    activeUsers = aCount ?? 0;
    totalCategories = cCount ?? 0;
    nodeList = nodesData ?? [];
    recentLogs = logsData ?? [];
  }
  const onlineNodes = nodeList.filter((n) => n.status === "online").length;
  const offlineNodes = nodeList.filter((n) => n.status === "offline").length;
  const errorNodes = nodeList.filter((n) => n.status === "api_error").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111827]">
            Administration Console
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Centralized governance for users, IoT categories, nodes, permissions, and security.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/dashboard/admin/nodes"
            className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition"
          >
            + Register Node
          </Link>
          {ctx.profile.role === "super_admin" && (
            <Link
              href="/dashboard/admin/users"
              className="rounded-xl border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-semibold text-[#111827] hover:bg-[#F8FAFC] transition"
            >
              Manage Users
            </Link>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <StatCard
          label="Total Users"
          value={totalUsers ?? 0}
          subtext={`${activeUsers ?? 0} active accounts`}
          icon={<Users className="h-5 w-5" />}
          tone="primary"
        />
        <StatCard
          label="IoT Categories"
          value={totalCategories ?? 0}
          icon={<FolderKanban className="h-5 w-5" />}
        />
        <StatCard
          label="Registered Nodes"
          value={nodeList.length}
          subtext={`${errorNodes} API errors`}
          icon={<Cpu className="h-5 w-5" />}
        />
        <StatCard
          label="Online Nodes"
          value={onlineNodes}
          icon={<Wifi className="h-5 w-5" />}
          tone="success"
        />
        <StatCard
          label="Offline Nodes"
          value={offlineNodes}
          icon={<WifiOff className="h-5 w-5" />}
          tone={offlineNodes > 0 ? "warning" : "default"}
        />
        <StatCard
          label="API Integration Status"
          value={errorNodes === 0 ? "Healthy" : `${errorNodes} Failing`}
          icon={<ShieldAlert className="h-5 w-5" />}
          tone={errorNodes === 0 ? "success" : "danger"}
        />
      </div>

      {/* Quick Admin Links */}
      {ctx.profile.role === "super_admin" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { title: "Users & Roles", href: "/dashboard/admin/users", icon: Users },
            { title: "Categories", href: "/dashboard/admin/categories", icon: FolderKanban },
            { title: "Permissions", href: "/dashboard/admin/permissions", icon: KeyRound },
            { title: "Audit Logs", href: "/dashboard/admin/audit-logs", icon: ScrollText },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.href}
                href={card.href}
                className="flex items-center gap-3 rounded-xl border border-[#E5E7EB] bg-white p-4 hover:border-[#2563EB] transition"
              >
                <div className="h-9 w-9 rounded-lg bg-[#2563EB]/10 text-[#2563EB] flex items-center justify-center">
                  <Icon className="h-4 w-4" />
                </div>
                <span className="text-sm font-semibold text-[#111827]">{card.title}</span>
              </Link>
            );
          })}
        </div>
      )}

      {/* Recent Administrative Activities */}
      <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-[#111827]">
            Recent Administrative Activities
          </h2>
          {ctx.profile.role === "super_admin" && (
            <Link
              href="/dashboard/admin/audit-logs"
              className="text-xs font-medium text-[#2563EB] hover:underline"
            >
              Full Audit Trail
            </Link>
          )}
        </div>

        {(recentLogs ?? []).length === 0 ? (
          <p className="text-xs text-[#64748B]">No administrative events recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-[#64748B]">
                  <th className="py-2 font-medium">Timestamp</th>
                  <th className="py-2 font-medium">Actor</th>
                  <th className="py-2 font-medium">Action</th>
                  <th className="py-2 font-medium">Target</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {(recentLogs ?? []).map((log) => (
                  <tr key={log.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-2.5 text-[#64748B]">
                      {formatISTDateTime(log.created_at)}
                    </td>
                    <td className="py-2.5 font-medium text-[#111827]">
                      {log.actor_email || "System"}
                    </td>
                    <td className="py-2.5 font-mono text-[#2563EB]">{log.action}</td>
                    <td className="py-2.5 text-[#64748B]">
                      {log.target_type} {log.target_id ? `(${log.target_id.slice(0, 8)})` : ""}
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
