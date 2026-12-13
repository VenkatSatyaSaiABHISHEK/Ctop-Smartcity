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
  const searchParams = request.nextUrl.searchParams;
  const limit = Math.min(Math.max(Number(searchParams.get("limit") || 50), 1), 1000);
  const offset = Math.max(Number(searchParams.get("offset") || 0), 0);
  const start = searchParams.get("start") || undefined;
  const end = searchParams.get("end") || undefined;
  const field = searchParams.get("field");

  if (start && Number.isNaN(new Date(start).getTime())) {
    return apiError("Invalid start timestamp.", 400, "VALIDATION_ERROR", auth.rateHeaders);
  }
  if (end && Number.isNaN(new Date(end).getTime())) {
    return apiError("Invalid end timestamp.", 400, "VALIDATION_ERROR", auth.rateHeaders);
  }

  try {
    const liveReadings = await fetchLiveReadingsForNode(node.id, {
      results: Math.min(limit + offset, 8000),
      start: start ? new Date(start).toISOString() : undefined,
      end: end ? new Date(end).toISOString() : undefined,
    });

    const sliced = liveReadings.slice(offset, offset + limit).map((row) => ({
      timestamp: row.recorded_at,
      ingested_at: row.ingested_at,
      data: field ? { [field]: row.values[field] ?? null } : row.values,
    }));

    return apiSuccess(
      {
        node_id: node.node_code,
        category: node.category?.slug ?? null,
        readings: sliced,
        pagination: { limit, offset, total: liveReadings.length },
      },
      200,
      auth.rateHeaders
    );
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : "Failed to fetch live readings from ThingSpeak.",
      502,
      "UPSTREAM_ERROR",
      auth.rateHeaders
    );
  }
}
