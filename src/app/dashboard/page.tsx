import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Cpu,
  FolderKanban,
  Wifi,
  WifiOff,
} from "lucide-react";
import { requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { listAuthorizedCategories, listAuthorizedNodes } from "@/lib/iot/queries";
import { DEMO_WORKER, isDemoMode } from "@/lib/demo/mock-store";
import { StatCard } from "@/components/ui/StatCard";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { WifiStatusCard } from "@/components/dashboard/WifiStatusCard";

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

function evaluateWifiNetworks(
  nodes: Array<{
    wifi_ssid?: string | null;
    status: string;
    last_reading_at: string | null;
  }>,
  referenceNowMs: number
) {
  const map = new Map<
    string,
    { ssid: string; total: number; online: number; delayed: number; noWifi: number }
  >();

  for (const n of nodes) {
    const ssid = n.wifi_ssid?.trim() || "Unassigned Network";
    const entry = map.get(ssid) ?? { ssid, total: 0, online: 0, delayed: 0, noWifi: 0 };
    entry.total += 1;

    const lastMs = n.last_reading_at ? new Date(n.last_reading_at).getTime() : 0;
    const isOver24h = !lastMs || referenceNowMs - lastMs >= ONE_DAY_MS;

    if (n.status === "online") {
      entry.online += 1;
    } else if (isOver24h || n.status === "offline" || n.status === "api_error") {
      if (isOver24h) {
        entry.noWifi += 1;
      } else {
        entry.delayed += 1;
      }
    } else {
      entry.delayed += 1;
    }
    map.set(ssid, entry);
  }

  return Array.from(map.values()).map((w) => {
    const state: "connected" | "delay" | "no_wifi" =
      w.online > 0 ? "connected" : w.delayed > 0 ? "delay" : "no_wifi";
    return { ...w, state };
  });
}

function getReferenceNowMs(demo: boolean): number {
  return demo ? new Date("2026-12-13T11:20:00Z").getTime() : Date.now();
}

export default async function DashboardOverviewPage() {
  const ctx = await requirePageAuth();
  if (ctx.profile.role === "super_admin") {
    redirect("/dashboard/admin");
  }
  const [categories, nodes] = await Promise.all([
    listAuthorizedCategories(ctx.userId, ctx.profile.role),
    listAuthorizedNodes(ctx.userId, ctx.profile.role),
  ]);

  let worker: { status?: string; last_heartbeat_at?: string } | null = null;
  if (isDemoMode()) {
    worker = DEMO_WORKER;
  } else {
    const admin = createAdminClient();
    const { data: workerRow } = await admin
      .from("worker_heartbeats")
      .select("status, last_heartbeat_at")
      .order("last_heartbeat_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    worker = workerRow;
  }

  const onlineCount = nodes.filter((n) => n.status === "online").length;
  const delayedCount = nodes.filter((n) => n.status === "delayed").length;
  const offlineCount = nodes.filter((n) => n.status === "offline").length;
  const errorNodes = nodes.filter((n) => n.status === "api_error");
  const attentionCount = delayedCount + offlineCount + errorNodes.length;

  const totalNodes = Math.max(nodes.length, 1);
  const onlinePct = Math.round((onlineCount / totalNodes) * 100);

  const referenceNowMs = getReferenceNowMs(isDemoMode());
  const wifiNetworks = evaluateWifiNetworks(nodes, referenceNowMs);
  const wifiConnectedCount = wifiNetworks.filter((w) => w.state === "connected").length;
  const wifiDelayCount = wifiNetworks.filter((w) => w.state === "delay").length;
  const wifiDownCount = wifiNetworks.filter((w) => w.state === "no_wifi").length;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111827]">
            Platform Overview
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Select a category to inspect its nodes, live data logs, and analytics.
          </p>
        </div>
      </div>

      {/* 4 Focused KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="IoT Categories"
          value={categories.length}
          subtext="Authorized domains"
          icon={<FolderKanban className="h-5 w-5" />}
          tone="primary"
        />
        <StatCard
          label="Total Nodes"
          value={nodes.length}
          subtext="Registered devices"
          icon={<Cpu className="h-5 w-5" />}
        />
        <StatCard
          label="Online Nodes"
          value={onlineCount}
          subtext={`${nodes.length > 0 ? onlinePct : 0}% availability`}
          icon={<Wifi className="h-5 w-5" />}
          tone="success"
        />
        <StatCard
          label="Offline / Attention"
          value={attentionCount}
          subtext={`${delayedCount} delayed · ${offlineCount} offline · ${errorNodes.length} error`}
          icon={<WifiOff className="h-5 w-5" />}
          tone={attentionCount > 0 ? "warning" : "default"}
        />
      </div>

      {/* Category Cards Grid — Primary Entry Point */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-[#111827]">Your IoT Categories</h2>
          <Link
            href="/dashboard/categories"
            className="text-xs font-medium text-[#2563EB] hover:underline"
          >
            View all categories →
          </Link>
        </div>
        {categories.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#64748B]">
            No categories assigned to your account yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {categories.map((cat) => {
              const catNodes = nodes.filter((n) => n.category_id === cat.id);
              const catOnline = catNodes.filter((n) => n.status === "online").length;
              return (
                <Link
                  key={cat.id}
                  href={`/dashboard/categories/${cat.id}`}
                  style={{
                    background: `linear-gradient(135deg, #FFFFFF 45%, ${cat.color}12 100%)`,
                  }}
                  className="group rounded-xl border border-[#E5E7EB] p-4 shadow-xs hover:border-[#2563EB] hover:shadow-sm transition"
                >
                  <div className="flex items-center justify-between">
                    <div
                      className="h-9 w-9 rounded-xl flex items-center justify-center border border-[#E5E7EB]"
                      style={{ backgroundColor: `${cat.color}12`, color: cat.color }}
                    >
                      <CategoryIcon icon={cat.icon} className="h-4 w-4" />
                    </div>
                    <ArrowRight className="h-4 w-4 text-[#94A3B8] group-hover:text-[#2563EB] transition" />
                  </div>
                  <h3 className="mt-2.5 text-sm font-semibold text-[#111827] group-hover:text-[#2563EB] transition">
                    {cat.name}
                  </h3>
                  <p className="mt-1 text-xs text-[#64748B]">
                    <strong className="text-[#111827]">{catNodes.length}</strong> nodes ·{" "}
                    <strong className="text-[#16A34A]">{catOnline}</strong> online
                  </p>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {/* Compact 2-Column Bottom Row: Wi-Fi & Network Status + System Health (Equal Height) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
        <WifiStatusCard
          networks={wifiNetworks}
          connectedCount={wifiConnectedCount}
          delayCount={wifiDelayCount}
          downCount={wifiDownCount}
        />

        {/* System Health & API Errors */}
        <div className="h-full rounded-xl border border-[#E5E7EB] bg-gradient-to-br from-white via-white to-[#F0FDF4]/50 p-4 shadow-xs flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#111827]">System Health</h2>
              <p className="text-xs text-[#64748B]">
                Infrastructure connectivity &amp; background telemetry worker
              </p>
            </div>
            <Activity className="h-4 w-4 text-[#16A34A]" />
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg border border-[#E5E7EB] bg-white p-3">
              <span className="text-[#64748B]">Database</span>
              <p className="mt-1 font-semibold text-[#16A34A]">Connected</p>
            </div>
            <div className="rounded-lg border border-[#E5E7EB] bg-white p-3">
              <span className="text-[#64748B]">Background Worker</span>
              <p
                className={`mt-1 font-semibold ${
                  worker?.status === "healthy" ? "text-[#16A34A]" : "text-[#D97706]"
                }`}
              >
                {worker?.status ? worker.status.toUpperCase() : "NOT STARTED"}
              </p>
            </div>
          </div>

          {errorNodes.length > 0 && (
            <div className="flex items-center gap-1.5 text-xs text-[#DC2626] font-medium">
              <AlertTriangle className="h-3.5 w-3.5" />
              {errorNodes.length} node(s) reporting API errors
            </div>
          )}

          <Link
            href="/dashboard/system-health"
            className="block text-center rounded-lg border border-[#E5E7EB] bg-white py-2 text-xs font-medium text-[#111827] hover:border-[#2563EB] transition"
          >
            Open System Health
          </Link>
        </div>
      </div>
    </div>
  );
}
