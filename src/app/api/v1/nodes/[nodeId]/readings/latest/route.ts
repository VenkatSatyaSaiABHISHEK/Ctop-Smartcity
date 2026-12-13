import { NextRequest } from "next/server";
import { authenticateV1Request, resolveAuthorizedNode } from "@/lib/api/v1-auth";
import { fetchLiveReadingsForNode } from "@/lib/iot/live-readings";
import { apiError, apiSuccess } from "@/lib/api/response";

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

  try {
    const live = await fetchLiveReadingsForNode(node.id, { results: 1 });
    const latest = live[0] ?? null;

    return apiSuccess(
      {
        node_id: node.node_code,
        category: node.category?.slug ?? null,
        timestamp: latest?.recorded_at ?? null,
        ingested_at: latest?.ingested_at ?? null,
        data: latest?.values ?? {},
      },
      200,
      auth.rateHeaders
    );
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : "Failed to fetch latest reading from ThingSpeak.",
      502,
      "UPSTREAM_ERROR",
      auth.rateHeaders
    );
  }
}
