/**
 * C-TOP Persistent 24/7 Background Telemetry Worker
 * Usage: npm run worker
 *
 * Polls enabled IoT nodes according to their configured poll_interval_seconds,
 * enforces request timeouts and exponential backoff on failures, prevents duplicate
 * readings via (node_id, recorded_at) unique constraint, and reports heartbeats.
 */
import "dotenv/config";
import { config as loadEnv } from "dotenv";
import * as path from "path";
import { createAdminClient } from "../src/lib/supabase/server";
import { syncNodeFromSource } from "../src/lib/iot/sync";

loadEnv({ path: path.resolve(process.cwd(), ".env.local") });

const WORKER_ID = process.env.WORKER_ID || "ctop-primary-worker";
const TICK_MS = Math.max(5000, Number(process.env.WORKER_POLL_TICK_MS || 15000));

const backoffState = new Map<string, { failures: number; nextRetryAt: number }>();

async function runPollCycle() {
  const admin = createAdminClient();
  const now = Date.now();

  const { data: nodes, error } = await admin
    .from("nodes")
    .select("id, node_code, expected_interval_seconds, last_sync_at, is_enabled")
    .eq("is_enabled", true)
    .is("deleted_at", null);

  if (error) {
    console.error("[Worker] Failed to query nodes:", error.message);
    await admin.from("worker_heartbeats").upsert({
      worker_id: WORKER_ID,
      status: "degraded",
      last_heartbeat_at: new Date().toISOString(),
      last_error: error.message,
    });
    return;
  }

  let polled = 0;
  let failures = 0;
  let lastError: string | null = null;

  for (const node of nodes ?? []) {
    const backoff = backoffState.get(node.id);
    if (backoff && now < backoff.nextRetryAt) {
      continue;
    }

    const intervalMs = Math.max(15_000, node.expected_interval_seconds * 1000);
    const lastSyncMs = node.last_sync_at ? new Date(node.last_sync_at).getTime() : 0;
    if (now - lastSyncMs < intervalMs) {
      continue;
    }

    polled += 1;
    const res = await syncNodeFromSource(node.id, 20);
    if (res.ok) {
      backoffState.delete(node.id);
      if (res.insertedCount > 0) {
        console.log(`[Worker] ${node.node_code}: ingested ${res.insertedCount} reading(s)`);
      }
    } else {
      failures += 1;
      lastError = res.error || "Unknown sync error";
      const prevFailures = backoff?.failures ?? 0;
      const nextFailures = prevFailures + 1;
      const delayMs = Math.min(15 * 60_000, 30_000 * Math.pow(2, nextFailures - 1));
      backoffState.set(node.id, { failures: nextFailures, nextRetryAt: now + delayMs });
      console.warn(`[Worker] ${node.node_code} sync failed (${nextFailures}x): ${lastError}`);
    }
  }

  await admin.from("worker_heartbeats").upsert({
    worker_id: WORKER_ID,
    status: failures > 0 && failures === polled ? "degraded" : "healthy",
    last_heartbeat_at: new Date().toISOString(),
    last_sync_at: polled > 0 ? new Date().toISOString() : undefined,
    nodes_polled: polled,
    failures_count: failures,
    last_error: lastError,
  });
}

async function main() {
  console.log(`[Worker] Starting ${WORKER_ID} (tick: ${TICK_MS}ms)`);
  await runPollCycle();
  setInterval(() => {
    runPollCycle().catch((err) => {
      console.error("[Worker] Unhandled cycle error:", err);
    });
  }, TICK_MS);
}

main().catch((err) => {
  console.error("[Worker] Fatal error:", err);
  process.exit(1);
});
