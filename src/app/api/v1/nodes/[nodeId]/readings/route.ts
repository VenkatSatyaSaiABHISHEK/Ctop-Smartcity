import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { authenticateV1Request, resolveAuthorizedNode } from "@/lib/api/v1-auth";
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
  const start = searchParams.get("start");
  const end = searchParams.get("end");
  const field = searchParams.get("field");

  const admin = createAdminClient();
  let query = admin
    .from("node_readings")
    .select("recorded_at, ingested_at, values", { count: "exact" })
    .eq("node_id", node.id)
    .order("recorded_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (start) {
    const startDate = new Date(start);
    if (Number.isNaN(startDate.getTime())) {
      return apiError("Invalid start timestamp.", 400, "VALIDATION_ERROR", auth.rateHeaders);
    }
    query = query.gte("recorded_at", startDate.toISOString());
  }

  if (end) {
    const endDate = new Date(end);
    if (Number.isNaN(endDate.getTime())) {
      return apiError("Invalid end timestamp.", 400, "VALIDATION_ERROR", auth.rateHeaders);
    }
    query = query.lte("recorded_at", endDate.toISOString());
  }

  const { data, count, error } = await query;
  if (error) {
    return apiError("Failed to load readings.", 500, "INTERNAL_ERROR", auth.rateHeaders);
  }

  const readings = (data ?? []).map((row) => {
    const vals = row.values as Record<string, unknown>;
    return {
      timestamp: row.recorded_at,
      ingested_at: row.ingested_at,
      data: field ? { [field]: vals[field] ?? null } : vals,
    };
  });

  return apiSuccess(
    {
      node_id: node.node_code,
      category: node.category?.slug ?? null,
      readings,
      pagination: { limit, offset, total: count ?? 0 },
    },
    200,
    auth.rateHeaders
  );
}
