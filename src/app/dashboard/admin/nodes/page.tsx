import Link from "next/link";
import { requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { RegisterNodeForm } from "@/components/admin/RegisterNodeForm";
import { BulkNodeImportCard } from "@/components/admin/BulkNodeImportCard";
import { NodeStatusBadge } from "@/components/ui/StatusBadge";
import { DEMO_CATEGORIES, DEMO_NODES, isDemoMode } from "@/lib/demo/mock-store";
import type { Category, NodeRecord } from "@/types/database";

export default async function AdminNodesPage() {
  await requirePageAuth(["super_admin"]);

  let categories: Category[] | null = null;
  let nodes: NodeRecord[] | null = null;

  if (isDemoMode()) {
    categories = DEMO_CATEGORIES;
    nodes = DEMO_NODES;
  } else {
    const admin = createAdminClient();
    const [{ data: catData }, { data: nodeData }] = await Promise.all([
      admin.from("categories").select("*").is("deleted_at", null).order("name").returns<Category[]>(),
      admin
        .from("nodes")
        .select("*, category:categories(name)")
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .returns<NodeRecord[]>(),
    ]);
    categories = catData;
    nodes = nodeData;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#111827]">Node Management</h1>
        <p className="mt-1 text-sm text-[#64748B]">
          Register ThingSpeak, HTTP REST, or MQTT nodes and manage their active lifecycle.
        </p>
      </div>

      <BulkNodeImportCard categories={categories ?? []} />

      <RegisterNodeForm categories={categories ?? []} />

      <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs">
        <h2 className="text-sm font-semibold text-[#111827] mb-4">
          Registered Nodes ({nodes?.length ?? 0})
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5E7EB] text-[#64748B]">
                <th className="py-2.5 font-medium">Node ID</th>
                <th className="py-2.5 font-medium">Name</th>
                <th className="py-2.5 font-medium">Category</th>
                <th className="py-2.5 font-medium">Status</th>
                <th className="py-2.5 font-medium text-right">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {(nodes ?? []).map((n) => (
                <tr key={n.id} className="hover:bg-[#F8FAFC]">
                  <td className="py-2.5 font-mono font-semibold text-[#2563EB]">{n.node_code}</td>
                  <td className="py-2.5 font-medium text-[#111827]">{n.name}</td>
                  <td className="py-2.5 text-[#64748B]">{n.category?.name ?? "—"}</td>
                  <td className="py-2.5">
                    <NodeStatusBadge status={n.status} />
                  </td>
                  <td className="py-2.5 text-right space-x-3">
                    <Link href={`/dashboard/nodes/${n.id}`} className="text-[#2563EB] hover:underline">
                      View
                    </Link>
                    <Link
                      href={`/dashboard/nodes/${n.id}/settings`}
                      className="text-[#64748B] hover:text-[#111827]"
                    >
                      Settings
                    </Link>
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
