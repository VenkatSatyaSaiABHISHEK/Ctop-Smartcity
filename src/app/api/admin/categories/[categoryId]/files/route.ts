import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedContext, canAccessCategory, recordAuditLog } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { apiError, apiSuccess } from "@/lib/api/response";

const MAX_FILE_BYTES = 15 * 1024 * 1024;
const ALLOWED_EXTS = [
  ".ino",
  ".cpp",
  ".c",
  ".h",
  ".hpp",
  ".py",
  ".js",
  ".ts",
  ".json",
  ".ini",
  ".txt",
  ".md",
  ".yaml",
  ".yml",
  ".zip",
];

interface CategoryCodeFile {
  path: string;
  name: string;
  size: number;
  storagePath: string;
  uploadedAt: string;
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ categoryId: string }> }
) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) return apiError("Authentication required.", 401, "UNAUTHORIZED");
  if (ctx.profile.role !== "super_admin") {
    return apiError("Only Super Admin can upload category code.", 403, "FORBIDDEN");
  }

  const { categoryId } = await context.params;
  const formData = await request.formData();
  const files = formData.getAll("files");
  const paths = formData.getAll("paths").map((p) => String(p));

  if (files.length === 0) {
    return apiError("Please select one or more code files or a folder.", 400, "VALIDATION_ERROR");
  }

  const admin = createAdminClient();
  const { data: category } = await admin
    .from("categories")
    .select("id, code_files")
    .eq("id", categoryId)
    .maybeSingle();

  if (!category) return apiError("Category not found.", 404, "NOT_FOUND");

  const existingFiles: CategoryCodeFile[] = Array.isArray(category.code_files)
    ? (category.code_files as CategoryCodeFile[])
    : [];
  const fileMap = new Map(existingFiles.map((f) => [f.path, f]));

  const uploaded: CategoryCodeFile[] = [];

  for (let i = 0; i < files.length; i += 1) {
    const file = files[i];
    if (!(file instanceof File) || file.size === 0 || file.size > MAX_FILE_BYTES) continue;

    const rawRelPath = (paths[i] || file.name).replace(/\\/g, "/");
    const safeRelPath = rawRelPath
      .split("/")
      .filter((seg) => seg && seg !== "." && seg !== "..")
      .map((seg) => seg.replace(/[^a-zA-Z0-9._-]/g, "_"))
      .join("/");

    if (!safeRelPath) continue;
    const lower = safeRelPath.toLowerCase();
    if (!ALLOWED_EXTS.some((ext) => lower.endsWith(ext))) {
      continue;
    }

    const storagePath = `categories/${categoryId}/${safeRelPath}`;
    const buffer = Buffer.from(await file.arrayBuffer());

    const { error: uploadErr } = await admin.storage
      .from("node-firmware")
      .upload(storagePath, buffer, {
        contentType: file.type || "text/plain",
        upsert: true,
      });

    if (uploadErr) {
      return apiError(`Failed to upload ${safeRelPath}: ${uploadErr.message}`, 500, "STORAGE_ERROR");
    }

    const entry: CategoryCodeFile = {
      path: safeRelPath,
      name: safeRelPath.split("/").pop() || file.name,
      size: file.size,
      storagePath,
      uploadedAt: new Date().toISOString(),
    };
    fileMap.set(safeRelPath, entry);
    uploaded.push(entry);
  }

  if (uploaded.length === 0) {
    return apiError(
      `No valid code files found. Allowed extensions: ${ALLOWED_EXTS.join(", ")}`,
      400,
      "VALIDATION_ERROR"
    );
  }

  const nextFiles = Array.from(fileMap.values()).sort((a, b) => a.path.localeCompare(b.path));
  await admin.from("categories").update({ code_files: nextFiles }).eq("id", categoryId);

  await recordAuditLog({
    actorId: ctx.userId,
    actorEmail: ctx.email,
    actorRole: ctx.profile.role,
    action: "CATEGORY_CODE_UPLOADED",
    targetType: "category",
    targetId: categoryId,
    details: { uploadedCount: uploaded.length, files: uploaded.map((u) => u.path) },
  });

  return apiSuccess({ uploadedCount: uploaded.length, codeFiles: nextFiles });
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ categoryId: string }> }
) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) return apiError("Authentication required.", 401, "UNAUTHORIZED");

  const { categoryId } = await context.params;
  const allowed = await canAccessCategory(ctx.userId, ctx.profile.role, categoryId);
  if (!allowed) return apiError("Forbidden.", 403, "FORBIDDEN");

  const filePath = request.nextUrl.searchParams.get("path");
  if (!filePath) return apiError("Missing file path parameter.", 400, "VALIDATION_ERROR");

  const admin = createAdminClient();
  const { data: category } = await admin
    .from("categories")
    .select("code_files")
    .eq("id", categoryId)
    .maybeSingle();

  const files: CategoryCodeFile[] = Array.isArray(category?.code_files)
    ? (category.code_files as CategoryCodeFile[])
    : [];
  const target = files.find((f) => f.path === filePath);
  if (!target) return apiError("File not found in this category.", 404, "NOT_FOUND");

  const { data: blob, error } = await admin.storage
    .from("node-firmware")
    .download(target.storagePath);

  if (error || !blob) {
    return apiError("Failed to download file from storage.", 500, "STORAGE_ERROR");
  }

  const arrayBuf = await blob.arrayBuffer();
  return new NextResponse(arrayBuf, {
    status: 200,
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${target.name}"`,
    },
  });
}
