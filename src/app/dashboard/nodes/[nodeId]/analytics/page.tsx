import Link from "next/link";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { getEffectiveNodePermissions, requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { NodeHeaderTabs } from "@/components/nodes/NodeHeaderTabs";
import { SingleMetricAreaChart } from "@/components/charts/TelemetryCharts";
import {
  DEMO_NODES,
  DEMO_PARAMETERS,
  getDemoReadingsForNode,
  isDemoMode,
} from "@/lib/demo/mock-store";
import type { NodeParameter, NodeReading, NodeRecord } from "@/types/database";

const RANGES: Record<string, { label: string; hours: number }> = {
  "24h": { label: "Last 24 Hours", hours: 24 },
  "7d": { label: "Last 7 Days", hours: 24 * 7 },
  "30d": { label: "Last 30 Days", hours: 24 * 30 },
  "90d": { label: "Last 90 Days", hours: 24 * 90 },
  all: { label: "All History", hours: 24 * 365 * 5 },
};

function computeSinceIso(hours: number): string {
  return new Date(Date.now() - hours * 3600 * 1000).toISOString();
}

export default async function NodeAnalyticsPage({
  params,
  searchParams,
}: {
  params: Promise<{ nodeId: string }>;
  searchParams: Promise<{ range?: string }>;
}) {
  const ctx = await requirePageAuth();
  const { nodeId } = await params;
  const { range = "7d" } = await searchParams;
  const activeRange = RANGES[range] ? range : "7d";
  const sinceIso = computeSinceIso(RANGES[activeRange].hours);

  let node: NodeRecord | null = null;
  let canConfigure = true;
  let canViewDocs = true;
  let activeParams: NodeParameter[] = [];
  let readingList: NodeReading[] = [];

  if (isDemoMode()) {
    node = DEMO_NODES.find((n) => n.id === nodeId) ?? null;
    if (!node) notFound();
    activeParams = DEMO_PARAMETERS.filter((p) => p.node_id === node!.id);
    readingList = getDemoReadingsForNode(node.id).slice().reverse();
  } else {
    const admin = createAdminClient();
    const { data: nodeRow } = await admin
      .from("nodes")
      .select("*, category:categories(*)")
      .eq("id", nodeId)
      .is("deleted_at", null)
      .maybeSingle<NodeRecord>();

    if (!nodeRow) notFound();
    node = nodeRow;

    const perms = await getEffectiveNodePermissions(
      ctx.userId,
      ctx.profile.role,
      node.id,
      node.category_id
    );
    if (!perms.canView) notFound();
    canConfigure = perms.canConfigure || ctx.profile.role === "super_admin";
    canViewDocs = perms.canViewDocs || ctx.profile.role === "super_admin";

    const [{ data: parameters }, { data: readings }, { data: hourlyRollups }] = await Promise.all([
      admin
        .from("node_parameters")
        .select("*")
        .eq("node_id", node.id)
        .eq("is_active", true)
        .order("display_order", { ascending: true })
        .returns<NodeParameter[]>(),
      admin
        .from("node_readings")
        .select("*")
        .eq("node_id", node.id)
        .gte("recorded_at", sinceIso)
        .order("recorded_at", { ascending: true })
        .limit(1000)
        .returns<NodeReading[]>(),
      admin
        .from("node_readings_hourly")
        .select("bucket_hour, stats")
        .eq("node_id", node.id)
        .gte("bucket_hour", sinceIso)
        .order("bucket_hour", { ascending: true })
        .limit(1000),
    ]);
    activeParams = parameters ?? [];
    if ((readings ?? []).length > 0) {
      readingList = readings ?? [];
    } else if ((hourlyRollups ?? []).length > 0) {
      // Fallback seamlessly to hourly rollups when raw rows have been pruned after retention
      readingList = (hourlyRollups ?? []).map((h, idx) => {
        const statsObj = (h.stats || {}) as Record<string, { avg?: number }>;
        const vals: Record<string, number | null> = {};
        for (const [k, v] of Object.entries(statsObj)) {
          vals[k] = typeof v?.avg === "number" ? v.avg : null;
        }
        return {
          id: `hourly-${idx}`,
          node_id: node!.id,
          recorded_at: h.bucket_hour,
          ingested_at: h.bucket_hour,
          source_entry_id: null,
          values: vals,
        };
      });
    } else {
      readingList = [];
    }
  }

  const chartPoints = readingList.map((r) => ({
    timeLabel: new Date(r.recorded_at).toLocaleString([], {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }),
    ...(r.values as Record<string, number | string | null>),
  }));

  const statsByParam = activeParams.map((p) => {
    const nums = readingList
      .map((r) => Number(r.values?.[p.parameter_key]))
      .filter((n) => Number.isFinite(n));

    if (nums.length === 0) {
      return { param: p, min: null, max: null, avg: null, count: 0 };
    }
    const min = Math.min(...nums);
    const max = Math.max(...nums);
    const avg = nums.reduce((a, b) => a + b, 0) / nums.length;
    return {
      param: p,
      min: Number(min.toFixed(2)),
      max: Number(max.toFixed(2)),
      avg: Number(avg.toFixed(2)),
      count: nums.length,
    };
  });

  return (
    <div className="space-y-6">
      <NodeHeaderTabs
        node={node}
        canConfigure={canConfigure}
        canViewDocs={canViewDocs}
      />

      {/* Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-white p-4 shadow-xs">
        <div className="flex items-center gap-2">
          {Object.entries(RANGES).map(([key, cfg]) => (
            <Link
              key={key}
              href={`/dashboard/nodes/${node.id}/analytics?range=${key}`}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                activeRange === key
                  ? "bg-[#2563EB] text-white"
                  : "bg-[#F8FAFC] text-[#64748B] hover:text-[#111827] border border-[#E5E7EB]"
              }`}
            >
              {cfg.label}
            </Link>
          ))}
        </div>

        <a
          href={`/api/nodes/${node.id}/export?start=${encodeURIComponent(sinceIso)}`}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#111827] hover:bg-[#F8FAFC]"
        >
          <Download className="h-3.5 w-3.5" />
          Export CSV
        </a>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {statsByParam.map(({ param, min, max, avg, count }) => (
          <div
            key={param.id}
            className="rounded-xl border border-[#E5E7EB] bg-white p-4 shadow-xs space-y-2"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[#111827]">{param.display_name}</p>
              <span className="text-[11px] text-[#64748B]">{count} pts</span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center pt-1">
              <div className="rounded-lg bg-[#F8FAFC] p-2">
                <p className="text-[10px] uppercase text-[#64748B]">Min</p>
                <p className="text-sm font-semibold text-[#111827]">
                  {min ?? "—"}
                  {min !== null && param.unit ? ` ${param.unit}` : ""}
                </p>
              </div>
              <div className="rounded-lg bg-[#F8FAFC] p-2">
                <p className="text-[10px] uppercase text-[#64748B]">Avg</p>
                <p className="text-sm font-semibold text-[#2563EB]">
                  {avg ?? "—"}
                  {avg !== null && param.unit ? ` ${param.unit}` : ""}
                </p>
              </div>
              <div className="rounded-lg bg-[#F8FAFC] p-2">
                <p className="text-[10px] uppercase text-[#64748B]">Max</p>
                <p className="text-sm font-semibold text-[#111827]">
                  {max ?? "—"}
                  {max !== null && param.unit ? ` ${param.unit}` : ""}
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Individual Parameter Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {activeParams.map((param) => (
          <div
            key={param.id}
            className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#111827]">
                {param.display_name} {param.unit ? `(${param.unit})` : ""}
              </h3>
              <span className="font-mono text-xs text-[#64748B]">{param.parameter_key}</span>
            </div>
            <SingleMetricAreaChart
              data={chartPoints}
              dataKey={param.parameter_key}
              label={param.display_name}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
