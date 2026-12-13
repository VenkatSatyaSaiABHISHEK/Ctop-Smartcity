import Link from "next/link";
import { requirePageAuth } from "@/lib/auth/session";
import { listAuthorizedNodes } from "@/lib/iot/queries";
import { NodeStatusBadge } from "@/components/ui/StatusBadge";

export default async function NodesListPage() {
  const ctx = await requirePageAuth();
  const nodes = await listAuthorizedNodes(ctx.userId, ctx.profile.role);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111827]">IoT Nodes</h1>
          <p className="mt-1 text-sm text-[#64748B]">
            All authorized sensor nodes, their live status, data sources, and telemetry links.
          </p>
        </div>
        {ctx.profile.role === "super_admin" && (
          <Link
            href="/dashboard/admin/nodes"
            className="inline-flex items-center justify-center rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1D4ED8] transition"
          >
            + Register New Node
          </Link>
        )}
      </div>

      {nodes.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-white p-12 text-center">
          <p className="text-sm font-medium text-[#111827]">No nodes available</p>
          <p className="mt-1 text-xs text-[#64748B]">
            No IoT nodes have been registered or assigned to your account yet.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-[#E5E7EB] bg-white shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8FAFC] border-b border-[#E5E7EB] text-xs text-[#64748B]">
                <tr>
                  <th className="px-5 py-3 font-medium">Node ID</th>
                  <th className="px-5 py-3 font-medium">Name</th>
                  <th className="px-5 py-3 font-medium">Category</th>
                  <th className="px-5 py-3 font-medium">Source</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Last Reading</th>
                  <th className="px-5 py-3 font-medium text-right">Tools</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {nodes.map((node) => (
                  <tr key={node.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-5 py-3.5 font-mono text-xs font-semibold text-[#2563EB]">
                      <Link href={`/dashboard/nodes/${node.id}`} className="hover:underline">
                        {node.node_code}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-[#111827]">{node.name}</p>
                      <p className="text-xs text-[#64748B]">{node.location || "—"}</p>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#64748B]">
                      {node.category?.name ?? "—"}
                    </td>
                    <td className="px-5 py-3.5 text-xs uppercase text-[#64748B]">
                      {node.data_source}
                    </td>
                    <td className="px-5 py-3.5">
                      <NodeStatusBadge status={node.status} />
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#64748B]">
                      {node.last_reading_at
                        ? new Date(node.last_reading_at).toLocaleString()
                        : "Never"}
                    </td>
                    <td className="px-5 py-3.5 text-right space-x-3 text-xs font-medium">
                      <Link
                        href={`/dashboard/nodes/${node.id}`}
                        className="text-[#2563EB] hover:underline"
                      >
                        Monitor
                      </Link>
                      <Link
                        href={`/dashboard/nodes/${node.id}/api`}
                        className="text-[#64748B] hover:text-[#111827]"
                      >
                        API
                      </Link>
                      <Link
                        href={`/dashboard/nodes/${node.id}/analytics`}
                        className="text-[#64748B] hover:text-[#111827]"
                      >
                        Analytics
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
