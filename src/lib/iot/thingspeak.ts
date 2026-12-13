export interface ThingSpeakDiscoveredField {
  fieldKey: string; // e.g. "field1"
  label: string;
  latestValue: string | number | null;
}

export interface ThingSpeakChannelInfo {
  id: number;
  name: string;
  description?: string;
  latitude?: string;
  longitude?: string;
  created_at?: string;
  updated_at?: string;
  last_entry_id?: number;
  [key: string]: unknown;
}

export interface ThingSpeakFeedEntry {
  created_at: string;
  entry_id: number;
  [key: string]: string | number | null | undefined;
}

export interface ThingSpeakTestResult {
  ok: boolean;
  channel?: ThingSpeakChannelInfo;
  discoveredFields: ThingSpeakDiscoveredField[];
  latestEntryAt?: string | null;
  detectedIntervalSeconds?: number | null;
  entryCount: number;
  error?: string;
}

const THINGSPEAK_BASE = "https://api.thingspeak.com";
const DEFAULT_TIMEOUT_MS = 10_000;

function validateChannelId(channelId: string): string {
  const cleaned = channelId.trim();
  if (!/^\d{1,12}$/.test(cleaned)) {
    throw new Error("Channel ID must be a numeric ThingSpeak channel identifier.");
  }
  return cleaned;
}

export async function fetchThingSpeakFeeds(
  channelId: string,
  readApiKey?: string | null,
  options: { results?: number; start?: string; end?: string; timeoutMs?: number } = {}
): Promise<{ channel: ThingSpeakChannelInfo; feeds: ThingSpeakFeedEntry[] }> {
  const validId = validateChannelId(channelId);
  const url = new URL(`${THINGSPEAK_BASE}/channels/${validId}/feeds.json`);
  if (readApiKey && readApiKey.trim()) {
    url.searchParams.set("api_key", readApiKey.trim());
  }
  url.searchParams.set("results", String(Math.min(Math.max(options.results ?? 20, 1), 8000)));
  if (options.start) url.searchParams.set("start", options.start);
  if (options.end) url.searchParams.set("end", options.end);

  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  );

  try {
    const res = await fetch(url.toString(), {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
      cache: "no-store",
    });

    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        throw new Error("ThingSpeak rejected the Read API Key or channel is private (HTTP " + res.status + ").");
      }
      if (res.status === 404) {
        throw new Error("ThingSpeak channel not found (HTTP 404).");
      }
      throw new Error(`ThingSpeak API returned HTTP ${res.status}.`);
    }

    const payload = (await res.json()) as {
      channel?: ThingSpeakChannelInfo;
      feeds?: ThingSpeakFeedEntry[];
    };

    if (!payload || typeof payload !== "object" || !payload.channel || !Array.isArray(payload.feeds)) {
      throw new Error("ThingSpeak returned an unexpected payload structure.");
    }

    return {
      channel: payload.channel,
      feeds: payload.feeds,
    };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error("ThingSpeak request timed out after 10 seconds.");
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

export async function testThingSpeakConnection(
  channelId: string,
  readApiKey?: string | null
): Promise<ThingSpeakTestResult> {
  try {
    const { channel, feeds } = await fetchThingSpeakFeeds(channelId, readApiKey, { results: 10 });

    const discoveredFields: ThingSpeakDiscoveredField[] = [];
    const latestFeed = feeds.length > 0 ? feeds[feeds.length - 1] : null;

    // Auto-detect update interval from consecutive ThingSpeak timestamps
    let detectedIntervalSeconds: number | null = null;
    if (feeds.length >= 2) {
      const diffs: number[] = [];
      for (let i = 1; i < feeds.length; i += 1) {
        const prev = new Date(feeds[i - 1].created_at).getTime();
        const curr = new Date(feeds[i].created_at).getTime();
        const diffSec = Math.round((curr - prev) / 1000);
        if (Number.isFinite(diffSec) && diffSec >= 10 && diffSec <= 86400) {
          diffs.push(diffSec);
        }
      }
      if (diffs.length > 0) {
        diffs.sort((a, b) => a - b);
        detectedIntervalSeconds = diffs[Math.floor(diffs.length / 2)];
      }
    }

    for (let i = 1; i <= 8; i += 1) {
      const key = `field${i}`;
      const label = channel[key];
      const latestVal = latestFeed ? latestFeed[key] : undefined;

      if (
        (typeof label === "string" && label.trim().length > 0) ||
        (latestVal !== undefined && latestVal !== null && String(latestVal).trim() !== "")
      ) {
        discoveredFields.push({
          fieldKey: key,
          label: typeof label === "string" && label.trim() ? label.trim() : `Field ${i}`,
          latestValue: latestVal ?? null,
        });
      }
    }

    return {
      ok: true,
      channel,
      discoveredFields,
      latestEntryAt: latestFeed?.created_at ?? null,
      detectedIntervalSeconds,
      entryCount: feeds.length,
    };
  } catch (err) {
    return {
      ok: false,
      discoveredFields: [],
      entryCount: 0,
      error: err instanceof Error ? err.message : "Failed to connect to ThingSpeak.",
    };
  }
}

export async function writeThingSpeakUpdate(
  writeApiKey: string,
  fields: Record<string, string | number>
): Promise<{ ok: boolean; entryId?: number; error?: string }> {
  const url = new URL(`${THINGSPEAK_BASE}/update.json`);
  url.searchParams.set("api_key", writeApiKey.trim());
  for (const [k, v] of Object.entries(fields)) {
    if (/^field[1-8]$/.test(k)) {
      url.searchParams.set(k, String(v));
    }
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

  try {
    const res = await fetch(url.toString(), {
      method: "POST",
      signal: controller.signal,
      cache: "no-store",
    });

    if (!res.ok) {
      return { ok: false, error: `ThingSpeak write failed with HTTP ${res.status}.` };
    }

    const data = (await res.json()) as { entry_id?: number } | number;
    if (typeof data === "number") {
      return data > 0 ? { ok: true, entryId: data } : { ok: false, error: "ThingSpeak rejected update (0)." };
    }
    if (data && typeof data.entry_id === "number" && data.entry_id > 0) {
      return { ok: true, entryId: data.entry_id };
    }
    return { ok: false, error: "ThingSpeak did not accept the update." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "ThingSpeak write error.",
    };
  } finally {
    clearTimeout(timeout);
  }
}
