import { NextRequest } from "next/server";
import { authenticateV1Request, resolveAuthorizedNode } from "@/lib/api/v1-auth";
import { computeNodeStatus } from "@/lib/iot/status";
import { apiSuccess } from "@/lib/api/response";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ nodeId: string }> }
) {
  const auth = await authenticateV1Request(request);
  if (auth.error) return auth.error;

  const { nodeId } = await context.params;
  const resolved = await resolveAuthorizedNode(nodeId, auth.ctx.userId, auth.ctx.profile.role);
  if (resolved.error) return resolved.error;

  const { node } = resolved;
  const computedStatus = computeNodeStatus({
    isEnabled: node.is_enabled,
    lastReadingAt: node.last_reading_at,
    lastSyncError: node.last_sync_error,
    expectedIntervalSeconds: node.expected_interval_seconds,
    warningMultiplier: Number(node.warning_threshold_multiplier),
    offlineMultiplier: Number(node.offline_threshold_multiplier),
  });

  return apiSuccess(
    {
      node_id: node.node_code,
      status: computedStatus,
      is_enabled: node.is_enabled,
      expected_interval_seconds: node.expected_interval_seconds,
      last_reading_at: node.last_reading_at,
      last_sync_at: node.last_sync_at,
      last_sync_error: node.last_sync_error,
    },
    200,
    auth.rateHeaders
  );
}
