"use client";

import { useState } from "react";
import { Check, Copy, KeyRound, Loader2, MapPin, Plus, Trash2 } from "lucide-react";
import type { ReadApiKeyItem } from "@/components/nodes/ExternalReadApiKeysCard";
import { formatISTDateTime } from "@/lib/format/datetime";

interface SimpleNode {
  id: string;
  node_code: string;
  name: string;
  location: string | null;
}

export function AdminReadKeysClient({
  nodes,
  initialKeys,
}: {
  nodes: SimpleNode[];
  initialKeys: ReadApiKeyItem[];
}) {
  const [keys, setKeys] = useState<ReadApiKeyItem[]>(initialKeys);
  const [selectedNodeId, setSelectedNodeId] = useState<string>(nodes[0]?.id ?? "");
  const [label, setLabel] = useState("");
  const [creating, setCreating] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  }

  async function copyText(text: string, marker: string, toastMsg: string) {
    await navigator.clipboard.writeText(text);
    setCopiedId(marker);
    showToast(toastMsg);
    setTimeout(() => setCopiedId(null), 2000);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedNodeId) return;
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/read-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nodeId: selectedNodeId,
          label: label.trim() || "External Website",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to generate Read API key.");
      } else if (json.key) {
        setKeys((prev) => [json.key, ...prev]);
        setLabel("");
        showToast("Read API key created. Ready to copy!");
      }
    } catch {
      setError("Network error while creating key.");
    } finally {
      setCreating(false);
    }
  }

  async function handleRevoke(keyId: string) {
    setRevokingId(keyId);
    setError(null);
    try {
      const res = await fetch(`/api/admin/read-keys/${keyId}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to revoke key.");
      } else {
        setKeys((prev) => prev.filter((k) => k.id !== keyId));
        showToast("Read API key revoked.");
      }
    } catch {
      setError("Network error while revoking key.");
    } finally {
      setRevokingId(null);
    }
  }

  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://ktop.kietscl.tech";

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[#2563EB]" />
          <h2 className="text-sm font-semibold text-[#111827]">Generate New Read API Key</h2>
        </div>

        {toast && (
          <div className="rounded-lg border border-[#16A34A]/20 bg-[#16A34A]/10 px-3 py-2 text-xs font-medium text-[#16A34A]">
            {toast}
          </div>
        )}
        {error && (
          <div className="rounded-lg border border-[#DC2626]/20 bg-[#DC2626]/10 px-3 py-2 text-xs text-[#DC2626]">
            {error}
          </div>
        )}

        <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <select
            value={selectedNodeId}
            onChange={(e) => setSelectedNodeId(e.target.value)}
            required
            className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-[#111827] focus:border-[#2563EB] focus:outline-none"
          >
            {nodes.length === 0 ? (
              <option value="">No active nodes found</option>
            ) : (
              nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.node_code} — {n.name} {n.location ? `(${n.location})` : ""}
                </option>
              ))
            )}
          </select>

          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Label (e.g. Air Quality Website)"
            className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-[#111827] focus:border-[#2563EB] focus:outline-none"
          />

          <button
            type="submit"
            disabled={creating || nodes.length === 0}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
          >
            {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            {creating ? "Generating..." : "Generate Read API Key"}
          </button>
        </form>
      </div>

      <div className="space-y-3">
        {keys.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#64748B]">
            No active Read API keys yet. Generate one above to share with an external website.
          </div>
        ) : (
          keys.map((k) => {
            const envBlock = `KTOP_READ_API_KEY=${k.raw_key}\nKTOP_NODE_NUMBER=${k.node_code}`;
            const publicEndpoint = `${origin}/api/public/v1/nodes/${k.node_code}`;

            return (
              <div
                key={k.id}
                className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-[#2563EB]/10 px-2 py-0.5 font-mono text-xs font-semibold text-[#2563EB]">
                      {k.node_code}
                    </span>
                    <span className="text-sm font-semibold text-[#111827]">{k.label}</span>
                    <span className="inline-flex items-center gap-1 text-xs text-[#64748B]">
                      <MapPin className="h-3.5 w-3.5" />
                      {k.location || "No location set"}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => copyText(envBlock, `env:${k.id}`, "Copied .env config!")}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
                    >
                      {copiedId === `env:${k.id}` ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedId === `env:${k.id}` ? "Copied .env!" : "Copy .env (Key + Node #)"}
                    </button>
                    <button
                      type="button"
                      onClick={() => copyText(k.raw_key, `key:${k.id}`, "Copied Read API Key!")}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F8FAFC]"
                    >
                      {copiedId === `key:${k.id}` ? (
                        <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      Copy Key
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRevoke(k.id)}
                      disabled={revokingId === k.id}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#DC2626]/25 bg-white px-2.5 py-1.5 text-xs font-medium text-[#DC2626] hover:bg-[#DC2626]/5 disabled:opacity-60"
                    >
                      {revokingId === k.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                      {revokingId === k.id ? "Revoking..." : "Revoke"}
                    </button>
                  </div>
                </div>

                <pre className="overflow-x-auto rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3 text-xs font-mono text-[#111827]">
                  {envBlock}
                </pre>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
                  <span>
                    Endpoint: <code className="font-mono text-[#111827]">{publicEndpoint}</code>
                  </span>
                  <span>
                    Last used:{" "}
                    {formatISTDateTime(k.last_used_at, "Never used yet")}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
