import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getEffectiveNodePermissions, requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { NodeHeaderTabs } from "@/components/nodes/NodeHeaderTabs";
import { AutoRefreshLive } from "@/components/nodes/AutoRefreshLive";
import { fetchLiveReadingsForNode } from "@/lib/iot/live-readings";
import { computeNodeStatus } from "@/lib/iot/status";
import { formatISTDateTime } from "@/lib/format/datetime";
import {
  DEMO_DATA_SOURCES,
  DEMO_NODES,
  DEMO_PARAMETERS,
  getDemoReadingsForNode,
  isDemoMode,
} from "@/lib/demo/mock-store";
import type { NodeDataSource, NodeParameter, NodeReading, NodeRecord } from "@/types/database";

export default async function NodeDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ nodeId: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const ctx = await requirePageAuth();
  const { nodeId } = await params;
  const { page: pageParam } = await searchParams;
  const pageSize = 20;
  const currentPage = Math.max(1, Math.min(400, Number(pageParam || 1) || 1));
  const fetchResultsCount = Math.min(currentPage * pageSize + 1, 8000);

  let node: NodeRecord | null = null;
  let perms = {
    canView: true,
    canConfigure: true,
    canViewDocs: true,
    canRevealReadKey: true,
    canRevealWriteKey: true,
  };
  let dataSource: NodeDataSource | null = null;
  let activeParams: NodeParameter[] = [];
  let readingList: NodeReading[] = [];
  let siblingNodes: Array<{ id: string; node_code: string; name: string; status: NodeRecord["status"] }> = [];

  if (isDemoMode()) {
    node = DEMO_NODES.find((n) => n.id === nodeId) ?? null;
    if (!node) notFound();
    dataSource = DEMO_DATA_SOURCES[node.id] ?? null;
    activeParams = DEMO_PARAMETERS.filter((p) => p.node_id === node!.id);
    readingList = getDemoReadingsForNode(node.id);
    siblingNodes = DEMO_NODES.filter((n) => n.category_id === node!.category_id).map((n) => ({
      id: n.id,
      node_code: n.node_code,
      name: n.name,
      status: n.status,
    }));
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

    perms = await getEffectiveNodePermissions(
      ctx.userId,
      ctx.profile.role,
      node.id,
      node.category_id
    );
    if (!perms.canView) notFound();

    const [{ data: ds }, { data: parameters }, liveReadings, { data: siblings }] =
      await Promise.all([
        admin.from("node_data_sources").select("*").eq("node_id", node.id).maybeSingle<NodeDataSource>(),
        admin
          .from("node_parameters")
          .select("*")
          .eq("node_id", node.id)
          .eq("is_active", true)
          .order("display_order", { ascending: true })
          .returns<NodeParameter[]>(),
        fetchLiveReadingsForNode(node.id, { results: fetchResultsCount }).catch(() => []),
        admin
          .from("nodes")
          .select("id, node_code, name, status")
          .eq("category_id", node.category_id)
          .is("deleted_at", null)
          .order("node_code", { ascending: true }),
      ]);
    dataSource = ds;
    activeParams = parameters ?? [];
    readingList = liveReadings;
    siblingNodes = (siblings ?? []) as typeof siblingNodes;
  }

  const latest = readingList[0] ?? null;
  const liveLastReadingAt = latest?.recorded_at ?? node.last_reading_at;
  const liveStatus = computeNodeStatus({
    isEnabled: node.is_enabled,
    lastReadingAt: liveLastReadingAt,
    lastSyncError: node.last_sync_error,
    expectedIntervalSeconds: node.expected_interval_seconds,
  });

  if (
    !isDemoMode() &&
    (liveStatus !== node.status || (latest?.recorded_at && latest.recorded_at !== node.last_reading_at))
  ) {
    const admin = createAdminClient();
    void admin
      .from("nodes")
      .update({
        status: liveStatus,
        last_reading_at: liveLastReadingAt,
        last_sync_at: new Date().toISOString(),
      })
      .eq("id", node.id);
  }

  const displayNode: NodeRecord = {
    ...node,
    status: liveStatus,
    last_reading_at: liveLastReadingAt,
  };
  const displaySiblings = siblingNodes.map((s) =>
    s.id === node.id ? { ...s, status: liveStatus } : s
  );

  const startIdx = (currentPage - 1) * pageSize;
  const pagedReadings = readingList.slice(startIdx, startIdx + pageSize);
  const hasOlder = readingList.length > startIdx + pageSize && currentPage < 400;
  const hasNewer = currentPage > 1;

  return (
    <div className="space-y-6">
      <NodeHeaderTabs
        node={displayNode}
        canConfigure={perms.canConfigure || ctx.profile.role === "super_admin"}
        canViewDocs={perms.canViewDocs || ctx.profile.role === "super_admin"}
        siblingNodes={displaySiblings}
      />

      {/* Dynamic Sensor Parameter Cards */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-semibold text-[#111827]">Live Sensor Parameters</h2>
          <div className="flex items-center gap-2.5">
            <AutoRefreshLive
              intervalSeconds={node.expected_interval_seconds}
              enabled={currentPage === 1 && node.is_enabled}
            />
            <span className="text-xs text-[#64748B]">
              Sensor timestamp:{" "}
              {latest ? `${formatISTDateTime(latest.recorded_at)} IST` : "No readings yet"}
            </span>
          </div>
        </div>

        {activeParams.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-white p-6 text-center text-sm text-[#64748B]">
            No parameters configured for this node yet.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-3">
            {activeParams.map((param) => {
              const rawVal = latest?.values?.[param.parameter_key];
              const displayVal =
                rawVal !== undefined && rawVal !== null ? String(rawVal) : "—";
              return (
                <div
                  key={param.id}
                  className="rounded-xl border border-[#E5E7EB] bg-white p-4 shadow-xs"
                >
                  <p className="text-xs font-medium text-[#64748B] truncate">{param.display_name}</p>
                  <p className="mt-1.5 text-xl font-bold tracking-tight text-[#111827]">
                    {displayVal}
                    {param.unit && displayVal !== "—" && (
                      <span className="ml-1 text-xs font-medium text-[#64748B]">
                        {param.unit}
                      </span>
                    )}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-[#94A3B8] truncate">
                    {param.field_key} → {param.parameter_key}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Live Data & Arrival Logs */}
      <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-sm font-semibold text-[#111827]">Live Data &amp; Arrival Logs</h2>
            <p className="text-xs text-[#64748B]">
              Exact sensor timestamps, platform ingestion timestamps, and recorded values
            </p>
          </div>
          <span className="text-xs font-mono text-[#64748B]">
            Page {currentPage} · Entries {pagedReadings.length > 0 ? startIdx + 1 : 0}–
            {startIdx + pagedReadings.length}
          </span>
        </div>

        {pagedReadings.length === 0 ? (
          <p className="text-xs text-[#64748B]">No telemetry logs recorded for this page.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-[#64748B]">
                  <th className="py-2.5 pr-4 font-medium">Entry #</th>
                  <th className="py-2.5 pr-4 font-medium">Node</th>
                  <th className="py-2.5 pr-4 font-medium">Status</th>
                  <th className="py-2.5 pr-4 font-medium">Recorded At</th>
                  <th className="py-2.5 pr-4 font-medium">Arrived At</th>
                  {activeParams.map((p) => (
                    <th key={p.id} className="py-2.5 pr-4 font-medium">
                      {p.display_name} {p.unit ? `(${p.unit})` : ""}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {pagedReadings.map((r, idx) => (
                  <tr key={r.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-2.5 pr-4 font-mono text-[#64748B] whitespace-nowrap">
                      #{r.source_entry_id ?? Math.max(1, readingList.length - (startIdx + idx))}
                    </td>
                    <td className="py-2.5 pr-4 whitespace-nowrap">
                      <span className="rounded bg-[#2563EB]/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#2563EB]">
                        {node.node_code}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#16A34A]/10 px-2 py-0.5 text-[11px] font-medium text-[#16A34A]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
                        Received
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-[#111827] whitespace-nowrap">
                      {formatISTDateTime(r.recorded_at)}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-[#64748B] whitespace-nowrap">
                      {formatISTDateTime(r.ingested_at)}
                    </td>
                    {activeParams.map((p) => {
                      const val = r.values?.[p.parameter_key];
                      return (
                        <td key={p.id} className="py-2.5 pr-4 font-mono font-semibold text-[#111827]">
                          {val !== undefined && val !== null ? String(val) : "—"}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Arrows for Live ThingSpeak History */}
        {(hasNewer || hasOlder) && (
          <div className="mt-4 pt-3 border-t border-[#E5E7EB] flex items-center justify-between text-xs">
            <div>
              {hasNewer ? (
                <Link
                  href={`/dashboard/nodes/${node.id}?page=${currentPage - 1}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 font-medium text-[#111827] hover:border-[#2563EB] hover:text-[#2563EB] transition"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Newer Data
                </Link>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-1.5 text-[#94A3B8]">
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Latest
                </span>
              )}
            </div>

            <span className="font-mono text-[#64748B]">Page {currentPage}</span>

            <div>
              {hasOlder ? (
                <Link
                  href={`/dashboard/nodes/${node.id}?page=${currentPage + 1}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 font-medium text-[#111827] hover:border-[#2563EB] hover:text-[#2563EB] transition"
                >
                  Older Data
                  <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-1.5 text-[#94A3B8]">
                  End of History
                  <ChevronRight className="h-3.5 w-3.5" />
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Node Metadata */}
      <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs">
        <h2 className="text-sm font-semibold text-[#111827] mb-4">Node Information</h2>
        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          <div className="rounded-lg bg-[#F8FAFC] p-3 border border-[#E5E7EB]">
            <dt className="text-[#64748B]">Internal Node ID</dt>
            <dd className="mt-1 font-mono font-medium text-[#111827]">{node.id}</dd>
          </div>
          <div className="rounded-lg bg-[#F8FAFC] p-3 border border-[#E5E7EB]">
            <dt className="text-[#64748B]">Data Source</dt>
            <dd className="mt-1 font-medium uppercase text-[#111827]">{node.data_source}</dd>
          </div>
          <div className="rounded-lg bg-[#F8FAFC] p-3 border border-[#E5E7EB]">
            <dt className="text-[#64748B]">Channel / Endpoint</dt>
            <dd className="mt-1 font-mono font-medium text-[#111827]">
              {dataSource?.thingspeak_channel_id || dataSource?.endpoint_url || "—"}
            </dd>
          </div>
          <div className="rounded-lg bg-[#F8FAFC] p-3 border border-[#E5E7EB]">
            <dt className="text-[#64748B]">Expected Update Interval</dt>
            <dd className="mt-1 font-medium text-[#111827]">
              Every {node.expected_interval_seconds}s
            </dd>
          </div>
          <div className="rounded-lg bg-[#F8FAFC] p-3 border border-[#E5E7EB]">
            <dt className="text-[#64748B]">Last Data Received</dt>
            <dd className="mt-1 font-medium text-[#111827]">
              {formatISTDateTime(displayNode.last_reading_at, "Never")}
            </dd>
          </div>
          <div className="rounded-lg bg-[#F8FAFC] p-3 border border-[#E5E7EB]">
            <dt className="text-[#64748B]">Area Wi-Fi Network (SSID)</dt>
            <dd className="mt-1 font-mono font-medium text-[#111827]">
              {node.wifi_ssid || "Not assigned"}
            </dd>
          </div>
          <div className="rounded-lg bg-[#F8FAFC] p-3 border border-[#E5E7EB]">
            <dt className="text-[#64748B]">Last Successful Sync</dt>
            <dd className="mt-1 font-medium text-[#111827]">
              {formatISTDateTime(node.last_sync_at, "Never")}
            </dd>
          </div>
        </dl>
        {node.last_sync_error && (
          <div className="mt-4 rounded-lg border border-[#DC2626]/20 bg-[#DC2626]/5 p-3 text-xs text-[#DC2626]">
            <strong>Last Sync Error:</strong> {node.last_sync_error}
          </div>
        )}
      </div>
    </div>
  );
}
