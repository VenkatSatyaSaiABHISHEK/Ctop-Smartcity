import { createAdminClient } from "@/lib/supabase/server";
import { decryptCredential } from "@/lib/crypto/credentials";
import { fetchThingSpeakFeeds } from "@/lib/iot/thingspeak";
import { computeNodeStatus } from "@/lib/iot/status";
import type { NodeDataSource, NodeRecord } from "@/types/database";

export interface SyncNodeResult {
  ok: boolean;
  nodeId: string;
  insertedCount: number;
  status: string;
  error?: string;
}

/**
 * Checks the upstream ThingSpeak channel status and latest reading timestamp
 * without storing sensor readings in Supabase PostgreSQL.
 */
export async function syncNodeFromSource(nodeId: string, resultsLimit = 5): Promise<SyncNodeResult> {
  const admin = createAdminClient();

  const { data: node, error: nodeErr } = await admin
    .from("nodes")
    .select("*")
    .eq("id", nodeId)
    .is("deleted_at", null)
    .single<NodeRecord>();

  if (nodeErr || !node) {
    return { ok: false, nodeId, insertedCount: 0, status: "offline", error: "Node not found." };
  }

  if (!node.is_enabled) {
    return { ok: true, nodeId, insertedCount: 0, status: "disabled" };
  }

  const [{ data: dataSource }, { data: credRows }] = await Promise.all([
    admin.from("node_data_sources").select("*").eq("node_id", nodeId).maybeSingle<NodeDataSource>(),
    admin
      .from("encrypted_api_credentials")
      .select("credential_type, ciphertext, iv, auth_tag")
      .eq("node_id", nodeId),
  ]);

  if (!dataSource || node.data_source !== "thingspeak" || !dataSource.thingspeak_channel_id) {
    return {
      ok: false,
      nodeId,
      insertedCount: 0,
      status: node.status,
      error: "No active ThingSpeak data source configured for this node.",
    };
  }

  let readApiKey: string | null = null;
  const readCred = credRows?.find((c) => c.credential_type === "thingspeak_read_key");
  if (readCred) {
    readApiKey = decryptCredential(readCred.ciphertext, readCred.iv, readCred.auth_tag);
  }

  try {
    const { feeds } = await fetchThingSpeakFeeds(dataSource.thingspeak_channel_id, readApiKey, {
      results: Math.min(Math.max(resultsLimit, 1), 20),
    });

    const latestFeed = feeds.length > 0 ? feeds[feeds.length - 1] : null;
    const latestReadingAt = latestFeed?.created_at
      ? new Date(latestFeed.created_at).toISOString()
      : node.last_reading_at;
    const latestEntryId =
      latestFeed && typeof latestFeed.entry_id === "number"
        ? latestFeed.entry_id
        : dataSource.last_entry_id;

    const newStatus = computeNodeStatus({
      isEnabled: node.is_enabled,
      lastReadingAt: latestReadingAt,
      lastSyncError: null,
      expectedIntervalSeconds: node.expected_interval_seconds,
      warningMultiplier: Number(node.warning_threshold_multiplier),
      offlineMultiplier: Number(node.offline_threshold_multiplier),
    });

    await Promise.all([
      admin
        .from("nodes")
        .update({
          last_reading_at: latestReadingAt,
          last_sync_at: new Date().toISOString(),
          last_sync_error: null,
          status: newStatus,
        })
        .eq("id", nodeId),
      admin
        .from("node_data_sources")
        .update({ last_entry_id: latestEntryId })
        .eq("node_id", nodeId),
    ]);

    if (newStatus !== node.status) {
      await admin.from("node_status_history").insert({
        node_id: nodeId,
        previous_status: node.status,
        new_status: newStatus,
        reason: "Live ThingSpeak status check",
      });
    }

    return { ok: true, nodeId, insertedCount: 0, status: newStatus };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Sync failed";
    await admin
      .from("nodes")
      .update({
        last_sync_at: new Date().toISOString(),
        last_sync_error: message,
        status: "api_error",
      })
      .eq("id", nodeId);

    if (node.status !== "api_error") {
      await admin.from("node_status_history").insert({
        node_id: nodeId,
        previous_status: node.status,
        new_status: "api_error",
        reason: message,
      });
    }

    return { ok: false, nodeId, insertedCount: 0, status: "api_error", error: message };
  }
}
