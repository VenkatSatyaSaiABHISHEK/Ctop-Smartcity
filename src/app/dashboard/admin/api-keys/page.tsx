import { requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { decryptReadApiKey, type NodeReadApiKeyRecord } from "@/lib/api/read-keys";
import { AdminReadKeysClient } from "@/components/admin/AdminReadKeysClient";
import type { ReadApiKeyItem } from "@/components/nodes/ExternalReadApiKeysCard";
import { isDemoMode } from "@/lib/demo/mock-store";

export default async function AdminReadApiKeysPage() {
  await requirePageAuth(["super_admin"]);

  if (isDemoMode()) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111827]">External Read API Keys</h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Connect Supabase to generate and manage node-scoped Read API keys.
          </p>
        </div>
      </div>
    );
  }

  const admin = createAdminClient();
  const [{ data: nodes }, { data: keyRows }] = await Promise.all([
    admin
      .from("nodes")
      .select("id, node_code, name, location")
      .is("deleted_at", null)
      .order("node_code", { ascending: true }),
    admin
      .from("node_read_api_keys")
      .select("*, node:nodes(id, node_code, name, location)")
      .eq("is_active", true)
      .is("revoked_at", null)
      .order("created_at", { ascending: false }),
  ]);

  const initialKeys: ReadApiKeyItem[] = (keyRows ?? []).map((row) => {
    const typed = row as NodeReadApiKeyRecord & {
      node: { id: string; node_code: string; name: string; location: string | null } | null;
    };
    let rawKey = "";
    try {
      rawKey = decryptReadApiKey(typed);
    } catch {
      rawKey = "";
    }
    return {
      id: typed.id,
      node_id: typed.node_id,
      node_code: typed.node?.node_code ?? "",
      node_name: typed.node?.name ?? "",
      location: typed.node?.location ?? null,
      label: typed.label,
      key_prefix: typed.key_prefix,
      raw_key: rawKey,
      last_used_at: typed.last_used_at,
      created_at: typed.created_at,
    };
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#111827]">External Read API Keys</h1>
        <p className="mt-1 text-sm text-[#64748B]">
          Issue read-only keys so open-source or project websites can fetch live sensor data &amp;
          synced node location using only <code className="font-mono text-[#111827]">KTOP_READ_API_KEY</code> and{" "}
          <code className="font-mono text-[#111827]">KTOP_NODE_NUMBER</code>.
        </p>
      </div>

      <AdminReadKeysClient nodes={nodes ?? []} initialKeys={initialKeys} />
    </div>
  );
}
