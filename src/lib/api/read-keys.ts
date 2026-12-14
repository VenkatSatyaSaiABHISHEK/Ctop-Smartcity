import crypto from "crypto";
import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { decryptCredential, encryptCredential } from "@/lib/crypto/credentials";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { apiError } from "@/lib/api/response";
import type { NodeRecord } from "@/types/database";

export interface NodeReadApiKeyRecord {
  id: string;
  node_id: string;
  label: string;
  key_hash: string;
  key_prefix: string;
  encrypted_key: string;
  iv: string;
  auth_tag: string;
  is_active: boolean;
  last_used_at: string | null;
  created_by: string | null;
  created_at: string;
  revoked_at: string | null;
}

export function hashReadApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey.trim()).digest("hex");
}

export function generateReadApiKeyPayload() {
  const rawKey = `ktop_live_${crypto.randomBytes(24).toString("hex")}`;
  const keyHash = hashReadApiKey(rawKey);
  const keyPrefix = `${rawKey.slice(0, 14)}••••${rawKey.slice(-4)}`;
  const encrypted = encryptCredential(rawKey);
  return {
    rawKey,
    keyHash,
    keyPrefix,
    encryptedKey: encrypted.ciphertext,
    iv: encrypted.iv,
    authTag: encrypted.authTag,
  };
}

export function decryptReadApiKey(record: Pick<NodeReadApiKeyRecord, "encrypted_key" | "iv" | "auth_tag">): string {
  return decryptCredential(record.encrypted_key, record.iv, record.auth_tag);
}

export const PUBLIC_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "x-api-key, authorization, content-type",
};

export async function authenticatePublicReadRequest(
  request: NextRequest,
  requestedNodeCodeOrId: string
) {
  const headerKey = request.headers.get("x-api-key")?.trim();
  const authHeader = request.headers.get("authorization")?.trim();
  const bearerKey = authHeader?.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : undefined;
  const queryKey = request.nextUrl.searchParams.get("api_key")?.trim();

  const rawKey = headerKey || bearerKey || queryKey;
  if (!rawKey || !rawKey.startsWith("ktop_live_")) {
    return {
      error: apiError(
        "Missing or invalid K-TOP Read API key. Pass it via x-api-key header.",
        401,
        "UNAUTHORIZED",
        PUBLIC_CORS_HEADERS
      ),
    };
  }

  const keyHash = hashReadApiKey(rawKey);
  const admin = createAdminClient();

  const { data: keyRow, error } = await admin
    .from("node_read_api_keys")
    .select("*, node:nodes(*, category:categories(id, slug, name, icon, color))")
    .eq("key_hash", keyHash)
    .eq("is_active", true)
    .is("revoked_at", null)
    .maybeSingle<NodeReadApiKeyRecord & { node: NodeRecord | null }>();

  if (error || !keyRow || !keyRow.node || keyRow.node.deleted_at) {
    return {
      error: apiError("Invalid or revoked Read API key.", 401, "UNAUTHORIZED", PUBLIC_CORS_HEADERS),
    };
  }

  const target = requestedNodeCodeOrId.trim();
  const matchesCode = keyRow.node.node_code.toUpperCase() === target.toUpperCase();
  const matchesId = keyRow.node.id === target;
  if (!matchesCode && !matchesId) {
    return {
      error: apiError(
        `This Read API key is scoped to node ${keyRow.node.node_code}, not ${target}.`,
        403,
        "FORBIDDEN",
        PUBLIC_CORS_HEADERS
      ),
    };
  }

  const rl = checkRateLimit(`pub-read:${keyRow.id}`, 120, 60_000);
  const headers = {
    ...PUBLIC_CORS_HEADERS,
    "X-RateLimit-Limit": String(rl.limit),
    "X-RateLimit-Remaining": String(rl.remaining),
    "X-RateLimit-Reset": String(Math.ceil(rl.resetAt / 1000)),
  };

  if (!rl.allowed) {
    return {
      error: apiError("Rate limit exceeded. Try again shortly.", 429, "RATE_LIMITED", headers),
    };
  }

  // Non-blocking last_used_at update
  void admin
    .from("node_read_api_keys")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", keyRow.id);

  return { keyRow, node: keyRow.node, headers };
}
