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
  const searchParams = request.nextUrl.searchParams;
  const limit = Math.min(Math.max(Number(searchParams.get("limit") || 50), 1), 1000);
  const offset = Math.max(Number(searchParams.get("offset") || 0), 0);
  const start = searchParams.get("start") || undefined;
  const end = searchParams.get("end") || undefined;
  const field = searchParams.get("field") || undefined;

  if (start && Number.isNaN(new Date(start).getTime())) {
    return apiError("Invalid start timestamp.", 400, "VALIDATION_ERROR", headers);
  }
  if (end && Number.isNaN(new Date(end).getTime())) {
    return apiError("Invalid end timestamp.", 400, "VALIDATION_ERROR", headers);
  }

  try {
    const liveReadings = await fetchLiveReadingsForNode(node.id, {
      results: Math.min(limit + offset, 8000),
      start: start ? new Date(start).toISOString() : undefined,
      end: end ? new Date(end).toISOString() : undefined,
    });

    const sliced = liveReadings.slice(offset, offset + limit).map((row) => ({
      entry_id: row.source_entry_id,
      timestamp: row.recorded_at,
      data: field ? { [field]: row.values[field] ?? null } : row.values,
    }));

    const latestReadingAt = liveReadings[0]?.recorded_at ?? node.last_reading_at;
    const liveStatus = computeNodeStatus({
      isEnabled: node.is_enabled,
      lastReadingAt: latestReadingAt,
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
        },
        readings: sliced,
        pagination: { limit, offset, total: liveReadings.length },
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
