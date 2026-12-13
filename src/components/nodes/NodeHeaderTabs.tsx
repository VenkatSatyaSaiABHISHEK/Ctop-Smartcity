"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Code2,
  ExternalLink,
  FileJson,
  RefreshCw,
  Settings,
} from "lucide-react";
import { NodeStatusBadge } from "@/components/ui/StatusBadge";
import type { NodeRecord } from "@/types/database";

function isSafeHttpUrl(url?: string | null): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function NodeHeaderTabs({
  node,
  canConfigure,
  canViewDocs,
  siblingNodes = [],
}: {
  node: NodeRecord;
  canConfigure: boolean;
  canViewDocs: boolean;
  siblingNodes?: Array<{ id: string; node_code: string; name: string; status: NodeRecord["status"] }>;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  const base = `/dashboard/nodes/${node.id}`;
  const tabs = [
    { label: "Live Monitoring", href: base, icon: Activity, show: true },
    { label: "Live JSON API", href: `${base}/api`, icon: FileJson, show: canViewDocs },
    { label: "Code & Docs", href: `${base}/code`, icon: Code2, show: canViewDocs },
    { label: "Analytics", href: `${base}/analytics`, icon: BarChart3, show: true },
    { label: "Settings", href: `${base}/settings`, icon: Settings, show: canConfigure },
  ].filter((t) => t.show);

  async function handleSyncNow(full = false) {
    setSyncing(true);
    setSyncMsg(null);
    try {
      const res = await fetch(`/api/nodes/${node.id}/sync${full ? "?full=1" : ""}`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setSyncMsg(data.error?.message || "Sync failed");
      } else {
        setSyncMsg(`Synced (${data.result?.insertedCount ?? 0} new readings)`);
        router.refresh();
      }
    } catch {
      setSyncMsg("Network error during sync");
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <Link
            href={node.category_id ? `/dashboard/categories/${node.category_id}` : "/dashboard/nodes"}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#64748B] hover:text-[#111827]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />{" "}
            {node.category?.name ? `Back to ${node.category.name}` : "Back to Nodes"}
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-[#111827]">{node.name}</h1>
            <span className="rounded-md bg-[#F8FAFC] border border-[#E5E7EB] px-2 py-0.5 font-mono text-xs font-semibold text-[#2563EB]">
              {node.node_code}
            </span>
            <NodeStatusBadge status={node.status} />
          </div>
          <p className="mt-1 text-xs text-[#64748B]">
            {node.category?.name ?? "Uncategorized"} · {node.location || "No location"} ·{" "}
            {node.hardware_type}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canConfigure && (
            <>
              <button
                type="button"
                onClick={() => handleSyncNow(false)}
                disabled={syncing}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-semibold text-[#111827] hover:bg-[#F8FAFC] disabled:opacity-60 transition"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
                {syncing ? "Syncing..." : "Sync Now"}
              </button>
              <button
                type="button"
                onClick={() => handleSyncNow(true)}
                disabled={syncing}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#2563EB]/30 bg-[#2563EB]/5 px-3.5 py-2 text-xs font-semibold text-[#2563EB] hover:bg-[#2563EB]/10 disabled:opacity-60 transition"
                title="Pull up to 8,000 historical entries from ThingSpeak into Supabase"
              >
                Pull Full History
              </button>
            </>
          )}

          {isSafeHttpUrl(node.dashboard_url) && (
            <a
              href={node.dashboard_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#1D4ED8] transition"
            >
              OPEN NODE DASHBOARD
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </div>

      {syncMsg && (
        <div className="rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs text-[#111827]">
          {syncMsg}
        </div>
      )}

      {/* Quick Node Switcher inside Category */}
      {siblingNodes.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 shadow-2xs">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mr-1">
            {node.category?.name || "Category"} Nodes ({siblingNodes.length}):
          </span>
          {siblingNodes.map((sib, idx) => {
            const isCurrent = sib.id === node.id;
            return (
              <Link
                key={sib.id}
                href={`/dashboard/nodes/${sib.id}`}
                className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  isCurrent
                    ? "bg-[#2563EB]/10 text-[#2563EB] font-semibold border border-[#2563EB]/25"
                    : "bg-[#F8FAFC] text-[#64748B] border border-[#E5E7EB] hover:border-[#2563EB]/40 hover:text-[#111827]"
                }`}
              >
                <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-white border border-[#E5E7EB] text-[10px] font-bold text-[#111827]">
                  {idx + 1}
                </span>
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    sib.status === "online"
                      ? "bg-[#16A34A]"
                      : sib.status === "delayed"
                        ? "bg-[#D97706]"
                        : "bg-[#94A3B8]"
                  }`}
                />
                <span className="font-mono">{sib.node_code}</span>
                <span className="hidden sm:inline text-[#64748B]">· {sib.name}</span>
              </Link>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5 border-b border-[#E5E7EB] pb-3">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition ${
                active
                  ? "bg-[#2563EB]/10 text-[#2563EB]"
                  : "bg-transparent text-[#64748B] hover:bg-slate-900/5 hover:text-[#111827]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
