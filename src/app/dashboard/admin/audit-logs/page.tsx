import { requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { DEMO_AUDIT_LOGS, isDemoMode } from "@/lib/demo/mock-store";
import { formatISTDateTime } from "@/lib/format/datetime";
import type { AuditLog } from "@/types/database";

export default async function AdminAuditLogsPage() {
  await requirePageAuth(["super_admin"]);
  const logs = isDemoMode()
    ? DEMO_AUDIT_LOGS
    : (
        await createAdminClient()
          .from("audit_logs")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(100)
          .returns<AuditLog[]>()
      ).data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#111827]">Security Audit Logs</h1>
        <p className="mt-1 text-sm text-[#64748B]">
          Immutable record of administrative actions, credential reveals, and permission changes.
        </p>
      </div>

      <div className="rounded-xl border border-[#E5E7EB] bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F8FAFC] border-b border-[#E5E7EB] text-[#64748B]">
              <tr>
                <th className="px-4 py-3 font-medium">Timestamp</th>
                <th className="px-4 py-3 font-medium">Actor</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">Action</th>
                <th className="px-4 py-3 font-medium">Target</th>
                <th className="px-4 py-3 font-medium">IP</th>
                <th className="px-4 py-3 font-medium">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {(logs ?? []).map((log) => (
                <tr key={log.id} className="hover:bg-[#F8FAFC]">
                  <td className="px-4 py-3 text-[#64748B] whitespace-nowrap">
                    {formatISTDateTime(log.created_at)}
                  </td>
                  <td className="px-4 py-3 font-medium text-[#111827]">
                    {log.actor_email || "System"}
                  </td>
                  <td className="px-4 py-3 text-[#64748B]">{log.actor_role || "—"}</td>
                  <td className="px-4 py-3 font-mono font-semibold text-[#2563EB]">{log.action}</td>
                  <td className="px-4 py-3 text-[#111827]">
                    {log.target_type}
                    {log.target_id ? ` (${log.target_id.slice(0, 8)})` : ""}
                  </td>
                  <td className="px-4 py-3 font-mono text-[#64748B]">{log.ip_address || "—"}</td>
                  <td className="px-4 py-3 font-mono text-[#64748B] max-w-xs truncate">
                    {JSON.stringify(log.details)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
