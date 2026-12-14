"use client";

import { useState } from "react";
import { Check, Copy, KeyRound, Loader2, MapPin, Plus, Trash2 } from "lucide-react";
import { formatISTDateTime } from "@/lib/format/datetime";

export interface ReadApiKeyItem {
  id: string;
  node_id: string;
  node_code: string;
  node_name: string;
  location: string | null;
  label: string;
  key_prefix: string;
  raw_key: string;
  last_used_at: string | null;
  created_at: string;
}

export function ExternalReadApiKeysCard({
  nodeId,
  nodeCode,
  nodeLocation,
  initialKeys,
}: {
  nodeId: string;
  nodeCode: string;
  nodeLocation: string | null;
  initialKeys: ReadApiKeyItem[];
}) {
  const [keys, setKeys] = useState<ReadApiKeyItem[]>(initialKeys);
  const [label, setLabel] = useState("");
  const [creating, setCreating] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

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

  async function handleCreateKey(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/read-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nodeId,
          label: label.trim() || "External Website",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to generate Read API key.");
      } else if (json.key) {
        setKeys((prev) => [json.key, ...prev]);
        setLabel("");
        showToast("Read API key created. Copy the .env block below.");
      }
    } catch {
      setError("Network error while creating Read API key.");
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
        setError(json.error || "Failed to revoke Read API key.");
      } else {
        setKeys((prev) => prev.filter((k) => k.id !== keyId));
        showToast("Read API key revoked.");
      }
    } catch {
      setError("Network error while revoking Read API key.");
    } finally {
      setRevokingId(null);
    }
  }

  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://ktop.kietscl.tech";
  const publicEndpoint = `${origin}/api/public/v1/nodes/${nodeCode}`;

  return (
    <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#2563EB]" />
            <h2 className="text-sm font-semibold text-[#111827]">
              External Read API Keys (For Open-Source / Project Websites)
            </h2>
          </div>
          <p className="mt-1 text-xs text-[#64748B]">
            Share a read-only K-TOP key + node number (<code className="font-mono text-[#111827]">{nodeCode}</code>)
            so external websites can fetch live sensor values &amp; location without exposing ThingSpeak keys.
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-2.5 py-1 text-xs text-[#64748B] shrink-0">
          <MapPin className="h-3.5 w-3.5 text-[#2563EB]" />
          <span>Synced Location:</span>
          <span className="font-medium text-[#111827]">{nodeLocation || "Not set"}</span>
        </div>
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

      <form onSubmit={handleCreateKey} className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Website / project label (e.g. Campus Air Quality Website)"
          className="flex-1 rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-[#111827] focus:border-[#2563EB] focus:outline-none"
        />
        <button
          type="submit"
          disabled={creating}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
        >
          {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
          {creating ? "Generating..." : "Generate Read API Key"}
        </button>
      </form>

      {keys.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#E5E7EB] bg-[#F8FAFC] p-4 text-xs text-[#64748B]">
          No external Read API keys created for node <span className="font-mono font-semibold text-[#111827]">{nodeCode}</span> yet.
          Click <strong>Generate Read API Key</strong> above to create a copyable <code className="font-mono">.env</code> config.
        </div>
      ) : (
        <div className="space-y-3">
          {keys.map((k) => {
            const envBlock = `KTOP_READ_API_KEY=${k.raw_key}\nKTOP_NODE_NUMBER=${k.node_code || nodeCode}`;
            const curlSnippet = `curl -X GET "${publicEndpoint}" \\\n  -H "x-api-key: ${k.raw_key}"`;

            return (
              <div
                key={k.id}
                className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold text-[#111827]">{k.label}</span>
                    <span className="ml-2 font-mono text-[11px] text-[#64748B]">{k.key_prefix}</span>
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
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F1F5F9]"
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
                      onClick={() =>
                        copyText(k.node_code || nodeCode, `node:${k.id}`, "Copied Node Number!")
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F1F5F9]"
                    >
                      {copiedId === `node:${k.id}` ? (
                        <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      Copy Node #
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

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div>
                    <p className="text-[11px] font-medium text-[#64748B] mb-1">
                      Paste in External Website <code className="font-mono">.env</code>
                    </p>
                    <pre className="overflow-x-auto rounded-lg border border-[#E5E7EB] bg-white p-3 text-xs font-mono text-[#111827]">
                      {envBlock}
                    </pre>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-[#64748B] mb-1">
                      Fetch Live Data + Synced Location (cURL)
                    </p>
                    <pre className="overflow-x-auto rounded-lg border border-[#E5E7EB] bg-white p-3 text-xs font-mono text-[#111827]">
                      {curlSnippet}
                    </pre>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
                  <span>
                    Public Read Endpoint: <code className="font-mono text-[#111827]">{publicEndpoint}</code>
                  </span>
                  <span>
                    Last used:{" "}
                    {formatISTDateTime(k.last_used_at, "Never used yet")}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
