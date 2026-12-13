import { createAdminClient } from "@/lib/supabase/server";
import { decryptCredential } from "@/lib/crypto/credentials";
import { fetchThingSpeakFeeds } from "@/lib/iot/thingspeak";
import { computeNodeStatus } from "@/lib/iot/status";
import type { NodeDataSource, NodeParameter, NodeRecord } from "@/types/database";

export interface SyncNodeResult {
  ok: boolean;
  nodeId: string;
  insertedCount: number;
  status: string;
  error?: string;
}

/**
 * Synchronizes a single node from its configured upstream data source (e.g., ThingSpeak).
 * Uses service_role admin client and decrypts credentials strictly server-side.
 */
export async function syncNodeFromSource(nodeId: string, resultsLimit = 50): Promise<SyncNodeResult> {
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

  const [{ data: dataSource }, { data: parameters }, { data: credRows }] = await Promise.all([
    admin.from("node_data_sources").select("*").eq("node_id", nodeId).maybeSingle<NodeDataSource>(),
    admin
      .from("node_parameters")
      .select("*")
      .eq("node_id", nodeId)
      .eq("is_active", true)
      .order("display_order", { ascending: true })
      .returns<NodeParameter[]>(),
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
    const isInitialBackfill = !dataSource.last_entry_id;
    const effectiveLimit = isInitialBackfill ? 200 : Math.min(resultsLimit, 200);
    const { feeds } = await fetchThingSpeakFeeds(dataSource.thingspeak_channel_id, readApiKey, {
      results: effectiveLimit,
    });

    const filteredFeeds =
      !isInitialBackfill && dataSource.last_entry_id
        ? feeds.filter(
            (f) => typeof f.entry_id !== "number" || f.entry_id > dataSource.last_entry_id!
          )
        : feeds;

    const activeParams = parameters ?? [];
    const rowsToInsert = filteredFeeds
      .filter((feed) => Boolean(feed.created_at))
      .map((feed) => {
        const mappedValues: Record<string, number | string | boolean | null> = {};

        if (activeParams.length > 0) {
          for (const param of activeParams) {
            const rawVal = feed[param.field_key];
            if (rawVal === undefined || rawVal === null || rawVal === "") {
              mappedValues[param.parameter_key] = null;
            } else if (param.data_type === "number") {
              const num = Number(rawVal);
              mappedValues[param.parameter_key] = Number.isFinite(num) ? num : null;
            } else if (param.data_type === "boolean") {
              mappedValues[param.parameter_key] = rawVal === "true" || rawVal === "1" || rawVal === 1;
            } else {
              mappedValues[param.parameter_key] = String(rawVal);
            }
          }
        } else {
          for (let i = 1; i <= 8; i += 1) {
            const fk = `field${i}`;
            if (feed[fk] !== undefined && feed[fk] !== null && feed[fk] !== "") {
              const num = Number(feed[fk]);
              mappedValues[fk] = Number.isFinite(num) ? num : String(feed[fk]);
            }
          }
        }

        return {
          node_id: nodeId,
          recorded_at: new Date(feed.created_at).toISOString(),
          source_entry_id: typeof feed.entry_id === "number" ? feed.entry_id : null,
          values: mappedValues,
        };
      });

    let insertedCount = 0;
    if (rowsToInsert.length > 0) {
      // Batch in chunks of 500 for large 8,000-row ThingSpeak history backfills
      for (let i = 0; i < rowsToInsert.length; i += 500) {
        const chunk = rowsToInsert.slice(i, i + 500);
        const { data: upserted, error: insertErr } = await admin
          .from("node_readings")
          .upsert(chunk, { onConflict: "node_id,recorded_at", ignoreDuplicates: true })
          .select("id");

        if (insertErr) {
          throw new Error(insertErr.message);
        }
        insertedCount += upserted?.length ?? 0;
      }
    }

    // Per-node rolling cap: when a node reaches 500+ raw readings, keep the latest 250
    // and delete the oldest readings so Supabase stays fast and bounded.
    const { count: totalNodeReadings } = await admin
      .from("node_readings")
      .select("id", { count: "exact", head: true })
      .eq("node_id", nodeId);

    if (totalNodeReadings && totalNodeReadings >= 500) {
      const { data: cutoffRow } = await admin
        .from("node_readings")
        .select("recorded_at")
        .eq("node_id", nodeId)
        .order("recorded_at", { ascending: false })
        .range(249, 249)
        .maybeSingle();

      if (cutoffRow?.recorded_at) {
        await admin
          .from("node_readings")
          .delete()
          .eq("node_id", nodeId)
          .lt("recorded_at", cutoffRow.recorded_at);
      }
    }

    const latestReadingAt =
      rowsToInsert.length > 0
        ? rowsToInsert[rowsToInsert.length - 1].recorded_at
        : node.last_reading_at;

    const latestEntryId =
      feeds.length > 0 && typeof feeds[feeds.length - 1].entry_id === "number"
        ? feeds[feeds.length - 1].entry_id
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
        reason: "Scheduled or manual ThingSpeak sync",
      });
    }

    return { ok: true, nodeId, insertedCount, status: newStatus };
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
