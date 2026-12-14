import { KeyRound, Lock, ShieldCheck } from "lucide-react";
import { requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { isDemoMode } from "@/lib/demo/mock-store";
import { formatISTDateTime } from "@/lib/format/datetime";

export default async function AdminSecurityPage() {
  await requirePageAuth(["super_admin"]);

  const creds = isDemoMode()
    ? [
        {
          id: "demo-cred-1",
          node_id: "node-water-001",
          credential_type: "thingspeak_read_key",
          masked_hint: "••••••••9X4K",
          key_version: 1,
          rotated_at: null,
          nodes: { node_code: "WATER_001", name: "Main Reservoir Tank A" },
        },
        {
          id: "demo-cred-2",
          node_id: "node-water-001",
          credential_type: "thingspeak_write_key",
          masked_hint: "••••••••2M8P",
          key_version: 1,
          rotated_at: null,
          nodes: { node_code: "WATER_001", name: "Main Reservoir Tank A" },
        },
      ]
    : (
        await createAdminClient()
          .from("encrypted_api_credentials")
          .select(
            "id, node_id, credential_type, masked_hint, key_version, rotated_at, updated_at, nodes(node_code, name)"
          )
          .order("updated_at", { ascending: false })
      ).data;

  const hasEncryptionKey = Boolean(
    process.env.CREDENTIAL_ENCRYPTION_KEY && /^[0-9a-fA-F]{64}$/.test(process.env.CREDENTIAL_ENCRYPTION_KEY)
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#111827]">Security &amp; Encryption</h1>
        <p className="mt-1 text-sm text-[#64748B]">
          Cryptographic vault posture, RLS enforcement, and encrypted API credential inventory.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#111827]">
            <Lock className="h-4 w-4 text-[#16A34A]" />
            AES-256-GCM Master Key
          </div>
          <p className="mt-2 text-xs text-[#64748B]">
            {hasEncryptionKey
              ? "Active 256-bit server-side encryption key configured."
              : "CREDENTIAL_ENCRYPTION_KEY is missing or invalid."}
          </p>
        </div>

        <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#111827]">
            <ShieldCheck className="h-4 w-4 text-[#16A34A]" />
            Supabase RLS &amp; Auth
          </div>
          <p className="mt-2 text-xs text-[#64748B]">
            Row Level Security enabled on all 15 tables. Encrypted credentials table is locked to
            service-role only.
          </p>
        </div>

        <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#111827]">
            <KeyRound className="h-4 w-4 text-[#2563EB]" />
            Encrypted Credentials Stored
          </div>
          <p className="mt-2 text-2xl font-bold text-[#111827]">{creds?.length ?? 0}</p>
        </div>
      </div>

      <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs">
        <h2 className="text-sm font-semibold text-[#111827] mb-4">Encrypted Credential Vault Inventory</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5E7EB] text-[#64748B]">
                <th className="py-2 font-medium">Node</th>
                <th className="py-2 font-medium">Credential Type</th>
                <th className="py-2 font-medium">Masked Hint</th>
                <th className="py-2 font-medium">Key Version</th>
                <th className="py-2 font-medium">Last Rotated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {(creds ?? []).map((c) => {
                const n = c.nodes as unknown as { node_code?: string; name?: string } | null;
                return (
                  <tr key={c.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-2.5 font-mono font-semibold text-[#2563EB]">
                      {n?.node_code || c.node_id}
                    </td>
                    <td className="py-2.5 text-[#111827]">{c.credential_type}</td>
                    <td className="py-2.5 font-mono text-[#64748B]">{c.masked_hint}</td>
                    <td className="py-2.5 text-[#64748B]">v{c.key_version}</td>
                    <td className="py-2.5 text-[#64748B]">
                      {formatISTDateTime(c.rotated_at, "Initial")}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
