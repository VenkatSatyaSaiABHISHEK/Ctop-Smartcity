import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedContext, getEffectiveNodePermissions } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { apiError } from "@/lib/api/response";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ nodeId: string }> }
) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) return apiError("Authentication required.", 401, "UNAUTHORIZED");

  const { nodeId } = await context.params;
  const perms = await getEffectiveNodePermissions(ctx.userId, ctx.profile.role, nodeId);
  if (!perms.canView) return apiError("Forbidden.", 403, "FORBIDDEN");

  const start = request.nextUrl.searchParams.get("start");
  const end = request.nextUrl.searchParams.get("end");

  const admin = createAdminClient();
  const [{ data: node }, { data: params }] = await Promise.all([
    admin.from("nodes").select("node_code, name").eq("id", nodeId).maybeSingle(),
    admin
      .from("node_parameters")
      .select("parameter_key, display_name, unit")
      .eq("node_id", nodeId)
      .eq("is_active", true)
      .order("display_order", { ascending: true }),
  ]);

  if (!node) return apiError("Node not found.", 404, "NOT_FOUND");

  let query = admin
    .from("node_readings")
    .select("recorded_at, values")
    .eq("node_id", nodeId)
    .order("recorded_at", { ascending: false })
    .limit(2000);

  if (start) query = query.gte("recorded_at", new Date(start).toISOString());
  if (end) query = query.lte("recorded_at", new Date(end).toISOString());

  const { data: readings, error } = await query;
  if (error) return apiError("Failed to export readings.", 500, "INTERNAL_ERROR");

  const paramList = params ?? [];
  const headers = [
    "recorded_at",
    ...paramList.map((p) => `${p.parameter_key}${p.unit ? ` (${p.unit})` : ""}`),
  ];

  const escapeCsv = (val: unknown) => {
    const str = val === null || val === undefined ? "" : String(val);
    return `"${str.replace(/"/g, '""')}"`;
  };

  const lines = [
    headers.map(escapeCsv).join(","),
    ...(readings ?? []).map((r) => {
      const vals = r.values as Record<string, unknown>;
      return [
        escapeCsv(r.recorded_at),
        ...paramList.map((p) => escapeCsv(vals[p.parameter_key] ?? "")),
      ].join(",");
    }),
  ];

  const csv = lines.join("\n");
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${node.node_code}-readings.csv"`,
    },
  });
}
