import type { NodeStatus } from "@/types/database";

export function computeNodeStatus(params: {
  isEnabled: boolean;
  lastReadingAt: string | null;
  lastSyncError: string | null;
  expectedIntervalSeconds: number;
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
  const expected = Math.max(10, params.expectedIntervalSeconds);
  const warnThreshold = expected * (params.warningMultiplier ?? 2.0);
  const offlineThreshold = expected * (params.offlineMultiplier ?? 5.0);

  if (ageSeconds <= warnThreshold) {
    return "online";
  }
  if (ageSeconds <= offlineThreshold) {
    return "delayed";
  }
  return "offline";
}
