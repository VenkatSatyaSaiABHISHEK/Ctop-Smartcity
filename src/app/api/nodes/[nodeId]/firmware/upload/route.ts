import { NextRequest } from "next/server";
import { getAuthenticatedContext, getEffectiveNodePermissions, recordAuditLog } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { isDemoMode } from "@/lib/demo/mock-store";
import { apiError, apiSuccess } from "@/lib/api/response";

const ALLOWED_EXTENSIONS = [".zip", ".ino", ".cpp", ".c", ".h", ".py", ".json", ".txt", ".md"];
const MAX_BYTES = 15 * 1024 * 1024; // 15 MB

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ nodeId: string }> }
) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) return apiError("Authentication required.", 401, "UNAUTHORIZED");

  if (isDemoMode()) {
    return apiError(
      "Firmware archive upload requires Supabase Storage (.env.local).",
      400,
      "DEMO_MODE_READONLY"
    );
  }

  const { nodeId } = await context.params;
  const perms = await getEffectiveNodePermissions(ctx.userId, ctx.profile.role, nodeId);
  if (!perms.canConfigure && ctx.profile.role !== "super_admin") {
    return apiError("Forbidden.", 403, "FORBIDDEN");
  }

  const formData = await request.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return apiError("Please select a firmware file or .zip archive.", 400, "VALIDATION_ERROR");
  }

  if (file.size === 0 || file.size > MAX_BYTES) {
    return apiError("File size must be between 1 byte and 15 MB.", 400, "VALIDATION_ERROR");
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const lower = safeName.toLowerCase();
  if (!ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
    return apiError(
      `Unsupported file type. Allowed: ${ALLOWED_EXTENSIONS.join(", ")}`,
      400,
      "VALIDATION_ERROR"
    );
  }

  const storagePath = `${nodeId}/${Date.now()}-${safeName}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const admin = createAdminClient();
  const { error: uploadErr } = await admin.storage
    .from("node-firmware")
    .upload(storagePath, buffer, {
      contentType: file.type || "application/octet-stream",
      upsert: true,
    });

  if (uploadErr) {
    return apiError(`Storage upload failed: ${uploadErr.message}`, 500, "STORAGE_ERROR");
  }

  await admin.from("node_firmware").upsert(
    {
      node_id: nodeId,
      firmware_archive_path: storagePath,
      firmware_archive_name: safeName,
      updated_by: ctx.userId,
    },
    { onConflict: "node_id" }
  );

  await recordAuditLog({
    actorId: ctx.userId,
    actorEmail: ctx.email,
    actorRole: ctx.profile.role,
    action: "FIRMWARE_ARCHIVE_UPLOADED",
    targetType: "node",
    targetId: nodeId,
    details: { fileName: safeName, sizeBytes: file.size },
  });

  return apiSuccess({ fileName: safeName, storagePath });
}
