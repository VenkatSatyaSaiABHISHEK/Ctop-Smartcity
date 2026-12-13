import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedContext, getEffectiveNodePermissions } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { isDemoMode } from "@/lib/demo/mock-store";
import { apiError } from "@/lib/api/response";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ nodeId: string }> }
) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) return apiError("Authentication required.", 401, "UNAUTHORIZED");

  const { nodeId } = await context.params;
  const perms = await getEffectiveNodePermissions(ctx.userId, ctx.profile.role, nodeId);
  if (!perms.canView || (!perms.canViewDocs && ctx.profile.role !== "super_admin")) {
    return apiError("Forbidden.", 403, "FORBIDDEN");
  }

  if (isDemoMode()) {
    const sampleIno = `// C-TOP Sample ESP32 Sketch for ${nodeId}\n// Upload your real .zip/.ino firmware once Supabase Storage is connected.\nvoid setup() {}\nvoid loop() {}\n`;
    return new NextResponse(sampleIno, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="${nodeId}-sample-firmware.ino"`,
      },
    });
  }

  const admin = createAdminClient();
  const { data: fw } = await admin
    .from("node_firmware")
    .select("firmware_archive_path, firmware_archive_name")
    .eq("node_id", nodeId)
    .maybeSingle();

  if (!fw?.firmware_archive_path) {
    return apiError("No firmware package uploaded for this node yet.", 404, "NOT_FOUND");
  }

  const { data: blob, error } = await admin.storage
    .from("node-firmware")
    .download(fw.firmware_archive_path);

  if (error || !blob) {
    return apiError("Failed to download firmware archive.", 500, "STORAGE_ERROR");
  }

  const arrayBuf = await blob.arrayBuffer();
  return new NextResponse(arrayBuf, {
    status: 200,
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${fw.firmware_archive_name || "firmware.zip"}"`,
    },
  });
}
