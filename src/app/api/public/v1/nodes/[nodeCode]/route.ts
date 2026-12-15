import { NextRequest, NextResponse } from "next/server";
import { authenticatePublicReadRequest, PUBLIC_CORS_HEADERS } from "@/lib/api/read-keys";
import { fetchLiveReadingsForNode } from "@/lib/iot/live-readings";
import { computeNodeStatus } from "@/lib/iot/status";
import { apiError, apiSuccess } from "@/lib/api/response";

export const dynamic = "force-dynamic";

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: PUBLIC_CORS_HEADERS });
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ nodeCode: string }> }
) {
  const { nodeCode } = await context.params;
  const auth = await authenticatePublicReadRequest(request, nodeCode);
  if (auth.error) return auth.error;

  const { node, headers } = auth;
  const resultsParam = Number(request.nextUrl.searchParams.get("results") || 1);
  const results = Math.min(Math.max(Number.isFinite(resultsParam) ? resultsParam : 1, 1), 200);

  try {
    const liveReadings = await fetchLiveReadingsForNode(node.id, { results });
    const latest = liveReadings[0] ?? null;
    const liveLastReadingAt = latest?.recorded_at ?? node.last_reading_at;
    const liveStatus = computeNodeStatus({
      isEnabled: node.is_enabled,
      lastReadingAt: liveLastReadingAt,
      lastSyncError: node.last_sync_error,
      expectedIntervalSeconds: node.expected_interval_seconds,
    });

    return apiSuccess(
      {
        node: {
          node_number: node.node_code,
          name: node.name,
          location: node.location ?? null,
          category: node.category
            ? { name: node.category.name, slug: node.category.slug }
            : null,
          status: liveStatus,
          update_interval_seconds: node.expected_interval_seconds,
          last_seen_at: liveLastReadingAt ?? node.last_sync_at,
        },
        latest: latest
          ? {
              entry_id: latest.source_entry_id,
              timestamp: latest.recorded_at,
              data: latest.values,
            }
          : null,
        readings: liveReadings.map((r) => ({
          entry_id: r.source_entry_id,
          timestamp: r.recorded_at,
          data: r.values,
        })),
      },
      200,
      {
        ...headers,
        "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      }
    );
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : "Failed to fetch live readings.",
      502,
      "UPSTREAM_ERROR",
      headers
    );
  }
}
