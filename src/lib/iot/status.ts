import type { NodeStatus } from "@/types/database";

// User-configured health thresholds:
// - Online: latest reading within 10 minutes
// - Delayed: 10 to 30 minutes since last reading
// - Offline: more than 30 minutes since last reading
export const NODE_DELAYED_AFTER_SECONDS = 10 * 60;
export const NODE_OFFLINE_AFTER_SECONDS = 30 * 60;

export function computeNodeStatus(params: {
  isEnabled: boolean;
  lastReadingAt: string | null;
  lastSyncError: string | null;
  expectedIntervalSeconds?: number;
  warningMultiplier?: number;
  offlineMultiplier?: number;
  nowMs?: number;
}): NodeStatus {
  if (!params.isEnabled) {
    return "disabled";
  }

  if (params.lastSyncError) {
    return "api_error";
  }

  if (!params.lastReadingAt) {
    return "offline";
  }

  const now = params.nowMs ?? Date.now();
  const lastMs = new Date(params.lastReadingAt).getTime();
  if (Number.isNaN(lastMs)) {
    return "offline";
  }

  const ageSeconds = Math.max(0, (now - lastMs) / 1000);

  if (ageSeconds <= NODE_DELAYED_AFTER_SECONDS) {
    return "online";
  }
  if (ageSeconds <= NODE_OFFLINE_AFTER_SECONDS) {
    return "delayed";
  }
  return "offline";
}
