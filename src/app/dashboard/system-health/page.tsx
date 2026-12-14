import { Activity, AlertTriangle, Database, HeartPulse, Radio } from "lucide-react";
import { requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { StatCard } from "@/components/ui/StatCard";
import { DEMO_WORKER, isDemoMode } from "@/lib/demo/mock-store";
import { formatISTTime } from "@/lib/format/datetime";
import type { WorkerHeartbeat } from "@/types/database";

async function loadSystemHealth() {
  if (isDemoMode()) {
    return {
      dbErr: null,
      workers: [DEMO_WORKER],
      errorNodes: [],
      dbLatencyMs: 4,
    };
  }
  const admin = createAdminClient();
  const dbStart = Date.now();
  const [{ error: dbErr }, { data: workers }, { data: errorNodes }] = await Promise.all([
    admin.from("system_settings").select("key").limit(1),
    admin
      .from("worker_heartbeats")
      .select("*")
      .order("last_heartbeat_at", { ascending: false })
      .returns<WorkerHeartbeat[]>(),
    admin
      .from("nodes")
      .select("id, node_code, name, last_sync_at, last_sync_error")
      .eq("status", "api_error")
      .is("deleted_at", null),
  ]);
  const dbLatencyMs = Date.now() - dbStart;
  return { dbErr, workers, errorNodes, dbLatencyMs };
}

export default async function SystemHealthPage() {
  await requirePageAuth();
  const { dbErr, workers, errorNodes, dbLatencyMs } = await loadSystemHealth();
  const primaryWorker = workers?.[0] ?? null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#111827]">System Health</h1>
        <p className="mt-1 text-sm text-[#64748B]">
          24/7 infrastructure diagnostics, database connectivity, and background worker telemetry.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="PostgreSQL Database"
          value={dbErr ? "Error" : "Connected"}
          subtext={`Query latency: ${dbLatencyMs} ms`}
          icon={<Database className="h-5 w-5" />}
          tone={dbErr ? "danger" : "success"}
        />
        <StatCard
          label="Background Worker"
          value={primaryWorker ? primaryWorker.status.toUpperCase() : "NOT RUNNING"}
          subtext={
            primaryWorker
              ? `Last heartbeat: ${formatISTTime(primaryWorker.last_heartbeat_at)}`
              : "Run npm run worker for 24/7 polling"
          }
          icon={<HeartPulse className="h-5 w-5" />}
          tone={primaryWorker?.status === "healthy" ? "success" : "warning"}
        />
        <StatCard
          label="Nodes Polled (Last Cycle)"
          value={primaryWorker?.nodes_polled ?? 0}
          subtext={`Failures: ${primaryWorker?.failures_count ?? 0}`}
          icon={<Radio className="h-5 w-5" />}
          tone="primary"
        />
        <StatCard
          label="Failing Integrations"
          value={errorNodes?.length ?? 0}
          subtext="Nodes in api_error state"
          icon={<AlertTriangle className="h-5 w-5" />}
          tone={(errorNodes?.length ?? 0) > 0 ? "danger" : "success"}
        />
      </div>

      <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs space-y-3">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-[#2563EB]" />
          <h2 className="text-sm font-semibold text-[#111827]">Recent Synchronization Errors</h2>
        </div>

        {!errorNodes || errorNodes.length === 0 ? (
          <p className="text-xs text-[#64748B]">All active upstream integrations are healthy.</p>
        ) : (
          <div className="space-y-2">
            {errorNodes.map((n) => (
              <div
                key={n.id}
                className="rounded-lg border border-[#DC2626]/20 bg-[#DC2626]/5 p-3 text-xs"
              >
                <span className="font-mono font-semibold text-[#DC2626]">{n.node_code}</span> —{" "}
                <span className="font-medium text-[#111827]">{n.name}</span>
                <p className="mt-1 text-[#64748B]">{n.last_sync_error}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
