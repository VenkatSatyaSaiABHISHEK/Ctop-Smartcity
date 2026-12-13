import { createAdminClient } from "@/lib/supabase/server";
import { decryptCredential } from "@/lib/crypto/credentials";
import { fetchThingSpeakFeeds } from "@/lib/iot/thingspeak";
import type { NodeDataSource, NodeParameter, NodeReading } from "@/types/database";

/**
 * Fetches and normalizes sensor readings directly from ThingSpeak in real time
 * without storing rows in Supabase PostgreSQL.
 */
export async function fetchLiveReadingsForNode(
  nodeId: string,
  options: { results?: number; start?: string; end?: string } = {}
): Promise<NodeReading[]> {
  const admin = createAdminClient();

  const [{ data: dataSource }, { data: parameters }, { data: readCred }] = await Promise.all([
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
      .select("ciphertext, iv, auth_tag")
      .eq("node_id", nodeId)
      .eq("credential_type", "thingspeak_read_key")
      .maybeSingle(),
  ]);

  if (!dataSource?.thingspeak_channel_id) {
    return [];
  }

  const readApiKey = readCred
    ? decryptCredential(readCred.ciphertext, readCred.iv, readCred.auth_tag)
    : null;

  const { feeds } = await fetchThingSpeakFeeds(dataSource.thingspeak_channel_id, readApiKey, {
    results: options.results ?? 40,
    start: options.start,
    end: options.end,
  });

  const activeParams = parameters ?? [];
  const mapped: NodeReading[] = feeds
    .filter((feed) => Boolean(feed.created_at))
    .map((feed) => {
      const values: Record<string, number | string | boolean | null> = {};

      if (activeParams.length > 0) {
        for (const param of activeParams) {
          const rawVal = feed[param.field_key];
          if (rawVal === undefined || rawVal === null || rawVal === "") {
            values[param.parameter_key] = null;
          } else if (param.data_type === "number") {
            const num = Number(rawVal);
            values[param.parameter_key] = Number.isFinite(num) ? num : null;
          } else if (param.data_type === "boolean") {
            values[param.parameter_key] = rawVal === "true" || rawVal === "1" || rawVal === 1;
          } else {
            values[param.parameter_key] = String(rawVal);
          }
        }
      } else {
        for (let i = 1; i <= 8; i += 1) {
          const fk = `field${i}`;
          if (feed[fk] !== undefined && feed[fk] !== null && feed[fk] !== "") {
            const num = Number(feed[fk]);
            values[fk] = Number.isFinite(num) ? num : String(feed[fk]);
          }
        }
      }

      const ts = new Date(feed.created_at).toISOString();
      return {
        id: `ts-${feed.entry_id ?? ts}`,
        node_id: nodeId,
        recorded_at: ts,
        ingested_at: ts,
        source_entry_id: typeof feed.entry_id === "number" ? feed.entry_id : null,
        values,
      };
    });

  // Return newest first by default
  return mapped.reverse();
}
