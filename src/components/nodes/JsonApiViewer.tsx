"use client";

import { useState } from "react";
import { Check, Copy, Eye, KeyRound, Play, ShieldAlert } from "lucide-react";
import { formatISTTime } from "@/lib/format/datetime";

export function JsonApiViewer({
  nodeId,
  nodeCode,
  initialPayload,
  canRevealReadKey,
  canRevealWriteKey,
  maskedCredentials,
}: {
  nodeId: string;
  nodeCode: string;
  initialPayload: Record<string, unknown>;
  canRevealReadKey: boolean;
  canRevealWriteKey: boolean;
  maskedCredentials: Array<{ credential_type: string; masked_hint: string }>;
}) {
  const endpointPath = `/api/v1/nodes/${nodeCode}/readings/latest`;
  const [jsonText, setJsonText] = useState(JSON.stringify(initialPayload, null, 2));
  const [httpStatus, setHttpStatus] = useState<number>(200);
  const [responseTimeMs, setResponseTimeMs] = useState<number | null>(null);
  const [fetchedAt, setFetchedAt] = useState<string>(new Date().toISOString());
  const [loading, setLoading] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);

  // Credential reveal state
  const [revealType, setRevealType] = useState<"thingspeak_read_key" | "thingspeak_write_key" | null>(null);
  const [reauthPassword, setReauthPassword] = useState("");
  const [revealedValue, setRevealedValue] = useState<string | null>(null);
  const [revealError, setRevealError] = useState<string | null>(null);
  const [revealing, setRevealing] = useState(false);

  async function handleTestEndpoint() {
    setLoading(true);
    const start = performance.now();
    try {
      const res = await fetch(endpointPath, { cache: "no-store" });
      const elapsed = Math.round(performance.now() - start);
      const data = await res.json();
      setHttpStatus(res.status);
      setResponseTimeMs(elapsed);
      setFetchedAt(new Date().toISOString());
      setJsonText(JSON.stringify(data, null, 2));
    } catch {
      setHttpStatus(500);
      setJsonText(JSON.stringify({ success: false, error: "Request failed" }, null, 2));
    } finally {
      setLoading(false);
    }
  }

  async function handleCopyUrl() {
    const fullUrl =
      typeof window !== "undefined" ? `${window.location.origin}${endpointPath}` : endpointPath;
    await navigator.clipboard.writeText(fullUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 1800);
  }

  async function handleCopyJson() {
    await navigator.clipboard.writeText(jsonText);
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 1800);
  }

  async function handleRevealSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!revealType) return;
    setRevealing(true);
    setRevealError(null);
    setRevealedValue(null);

    try {
      const res = await fetch(`/api/nodes/${nodeId}/credentials/reveal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credentialType: revealType, password: reauthPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRevealError(data.error?.message || "Failed to reveal credential.");
      } else {
        setRevealedValue(data.value);
        setReauthPassword("");
      }
    } catch {
      setRevealError("Network error while verifying credentials.");
    } finally {
      setRevealing(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Endpoint Card */}
      <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#111827]">Internal K-TOP API Endpoint</h2>
            <p className="text-xs text-[#64748B]">
              Authenticated proxy endpoint — never exposes upstream ThingSpeak keys.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyUrl}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F8FAFC]"
            >
              {copiedUrl ? <Check className="h-3.5 w-3.5 text-[#16A34A]" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedUrl ? "Copied URL" : "Copy API URL"}
            </button>
            <button
              type="button"
              onClick={handleTestEndpoint}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
            >
              <Play className="h-3.5 w-3.5" />
              {loading ? "Fetching..." : "Execute Request"}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-2.5 font-mono text-xs">
          <span className="rounded bg-[#16A34A]/15 px-2 py-0.5 font-bold text-[#16A34A]">GET</span>
          <span className="text-[#111827] break-all">{endpointPath}</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-lg border border-[#E5E7EB] p-3">
            <span className="text-[#64748B]">Authentication</span>
            <p className="mt-0.5 font-medium text-[#111827]">Session Cookie or Bearer JWT</p>
          </div>
          <div className="rounded-lg border border-[#E5E7EB] p-3">
            <span className="text-[#64748B]">HTTP Status</span>
            <p className="mt-0.5 font-mono font-semibold text-[#16A34A]">{httpStatus} OK</p>
          </div>
          <div className="rounded-lg border border-[#E5E7EB] p-3">
            <span className="text-[#64748B]">Response Time / Timestamp</span>
            <p className="mt-0.5 font-mono text-[#111827]">
              {responseTimeMs !== null ? `${responseTimeMs} ms · ` : ""}
              {formatISTTime(fetchedAt)}
            </p>
          </div>
        </div>
      </div>

      {/* Live JSON Response */}
      <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#111827]">Latest JSON Response</h3>
          <button
            type="button"
            onClick={handleCopyJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#F8FAFC]"
          >
            {copiedJson ? <Check className="h-3.5 w-3.5 text-[#16A34A]" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedJson ? "Copied JSON" : "Copy JSON"}
          </button>
        </div>

        <pre className="overflow-x-auto rounded-xl bg-[#0F172A] p-4 text-xs font-mono text-slate-100 leading-relaxed">
          {jsonText}
        </pre>

        <div className="pt-2">
          <p className="text-xs font-medium text-[#64748B] mb-1.5">Example HTTP Request (cURL)</p>
          <pre className="overflow-x-auto rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3 text-xs font-mono text-[#111827]">
{`curl -X GET "https://<YOUR_KTOP_DOMAIN>${endpointPath}" \\
  -H "Authorization: Bearer <YOUR_SUPABASE_ACCESS_TOKEN>"`}
          </pre>
        </div>
      </div>

      {/* Controlled Credential Access */}
      <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[#2563EB]" />
          <h3 className="text-sm font-semibold text-[#111827]">Upstream Credential Vault</h3>
        </div>
        <p className="text-xs text-[#64748B]">
          Upstream API keys are encrypted at rest (AES-256-GCM). Explicit Super Admin approval and
          password re-authentication are required to reveal a key. All reveals are audit-logged.
        </p>

        {maskedCredentials.length === 0 ? (
          <p className="text-xs text-[#64748B]">No encrypted credentials stored for this node.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {maskedCredentials.map((cred) => {
              const isRead = cred.credential_type === "thingspeak_read_key";
              const allowed = isRead ? canRevealReadKey : canRevealWriteKey;
              return (
                <div
                  key={cred.credential_type}
                  className="flex items-center justify-between rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3"
                >
                  <div>
                    <p className="text-xs font-semibold text-[#111827]">{cred.credential_type}</p>
                    <p className="font-mono text-xs text-[#64748B]">{cred.masked_hint}</p>
                  </div>
                  {allowed ? (
                    <button
                      type="button"
                      onClick={() => {
                        setRevealType(cred.credential_type as "thingspeak_read_key" | "thingspeak_write_key");
                        setRevealedValue(null);
                        setRevealError(null);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#111827] hover:border-[#2563EB]"
                    >
                      <Eye className="h-3.5 w-3.5" /> Reveal
                    </button>
                  ) : (
                    <span className="text-[11px] font-medium text-[#94A3B8]">Restricted</span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {revealType && (
          <form
            onSubmit={handleRevealSubmit}
            className="rounded-xl border border-[#D97706]/30 bg-[#D97706]/5 p-4 space-y-3"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-[#D97706]">
              <ShieldAlert className="h-4 w-4" />
              Re-authenticate to reveal {revealType}
            </div>
            {revealError && <p className="text-xs text-[#DC2626]">{revealError}</p>}
            {revealedValue ? (
              <div className="space-y-2">
                <p className="text-xs text-[#16A34A] font-medium">
                  Decrypted key (logged to security audit trail):
                </p>
                <div className="rounded-lg bg-white border border-[#E5E7EB] px-3 py-2 font-mono text-xs text-[#111827] select-all">
                  {revealedValue}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRevealType(null);
                    setRevealedValue(null);
                  }}
                  className="text-xs font-medium text-[#64748B] hover:text-[#111827]"
                >
                  Close
                </button>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="password"
                  required
                  value={reauthPassword}
                  onChange={(e) => setReauthPassword(e.target.value)}
                  placeholder="Enter your K-TOP password"
                  className="flex-1 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs focus:border-[#2563EB] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={revealing}
                  className="rounded-lg bg-[#2563EB] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
                >
                  {revealing ? "Verifying..." : "Confirm & Reveal"}
                </button>
                <button
                  type="button"
                  onClick={() => setRevealType(null)}
                  className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs text-[#64748B]"
                >
                  Cancel
                </button>
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
