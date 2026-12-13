import { NextRequest } from "next/server";
import { z } from "zod";
import { getAuthenticatedContext, recordAuditLog } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { encryptCredential } from "@/lib/crypto/credentials";
import { validateSafeExternalUrl } from "@/lib/security/url-validator";
import { syncNodeFromSource } from "@/lib/iot/sync";
import { apiError, apiSuccess } from "@/lib/api/response";

const paramSchema = z.object({
  fieldKey: z.string().regex(/^field[1-8]$/),
  parameterKey: z.string().regex(/^[a-z0-9_]+$/),
  displayName: z.string().min(1).max(80),
  unit: z.string().max(24).default(""),
});

const registerSchema = z.object({
  name: z.string().min(2).max(120),
  nodeCode: z.string().min(2).max(40).regex(/^[A-Za-z0-9_-]+$/),
  categoryId: z.string().uuid(),
  location: z.string().max(160).default(""),
  description: z.string().max(500).default(""),
  hardwareType: z.string().max(80).default("ESP32-WROOM-32"),
  sensors: z.array(z.string().min(1).max(80)).default([]),
  wifiSsid: z.string().max(80).optional().default(""),
  wifiPassword: z.string().max(128).optional().default(""),
  dataSource: z.enum(["thingspeak", "http_rest", "mqtt"]).default("thingspeak"),
  channelId: z.string().optional().default(""),
  readApiKey: z.string().optional().default(""),
  writeApiKey: z.string().optional().default(""),
  expectedIntervalSeconds: z.number().int().min(10).max(86400).default(60),
  dashboardUrl: z.string().optional().default(""),
  repoUrl: z.string().optional().default(""),
  isEnabled: z.boolean().default(true),
  parameters: z.array(paramSchema).default([]),
});

export async function POST(request: NextRequest) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) return apiError("Authentication required.", 401, "UNAUTHORIZED");
  if (!["super_admin", "admin"].includes(ctx.profile.role)) {
    return apiError("Forbidden.", 403, "FORBIDDEN");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("Invalid JSON payload.", 400, "VALIDATION_ERROR");
  }

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(parsed.error.issues[0]?.message || "Validation failed.", 400, "VALIDATION_ERROR");
  }

  const data = parsed.data;
  const nodeCode = data.nodeCode.trim().toUpperCase();

  let safeDashboardUrl: string | null = null;
  if (data.dashboardUrl.trim()) {
    const check = validateSafeExternalUrl(data.dashboardUrl);
    if (!check.valid) return apiError(`Dashboard URL: ${check.error}`, 400, "VALIDATION_ERROR");
    safeDashboardUrl = check.url;
  }

  let safeRepoUrl: string | null = null;
  if (data.repoUrl.trim()) {
    const check = validateSafeExternalUrl(data.repoUrl);
    if (!check.valid) return apiError(`Repository URL: ${check.error}`, 400, "VALIDATION_ERROR");
    safeRepoUrl = check.url;
  }

  const admin = createAdminClient();
  const { data: parentCat } = await admin
    .from("categories")
    .select("microcontroller, sensors, dashboard_url, repo_url")
    .eq("id", data.categoryId)
    .maybeSingle();

  const resolvedHardware =
    (parentCat?.microcontroller && parentCat.microcontroller.trim()) ||
    data.hardwareType.trim();
  const resolvedSensors =
    data.sensors.length > 0
      ? data.sensors
      : Array.isArray(parentCat?.sensors)
        ? (parentCat.sensors as string[])
        : [];
  const resolvedDashboardUrl = safeDashboardUrl || parentCat?.dashboard_url || null;
  const resolvedRepoUrl = safeRepoUrl || parentCat?.repo_url || null;

  const { data: node, error: nodeErr } = await admin
    .from("nodes")
    .insert({
      node_code: nodeCode,
      name: data.name.trim(),
      category_id: data.categoryId,
      location: data.location.trim(),
      description: data.description.trim(),
      hardware_type: resolvedHardware,
      wifi_ssid: data.wifiSsid.trim(),
      data_source: data.dataSource,
      expected_interval_seconds: data.expectedIntervalSeconds,
      dashboard_url: resolvedDashboardUrl,
      status: data.isEnabled ? "offline" : "disabled",
      is_enabled: data.isEnabled,
      created_by: ctx.userId,
    })
    .select("*")
    .single();

  if (nodeErr || !node) {
    return apiError(nodeErr?.message || "Failed to register node.", 400, "DB_ERROR");
  }

  // Save data source
  await admin.from("node_data_sources").insert({
    node_id: node.id,
    source_type: data.dataSource,
    thingspeak_channel_id: data.channelId.trim() || null,
    poll_interval_seconds: Math.max(15, data.expectedIntervalSeconds),
  });

  // Save encrypted credentials (AES-256-GCM)
  const credsToInsert = [];
  if (data.readApiKey.trim()) {
    const enc = encryptCredential(data.readApiKey.trim());
    credsToInsert.push({
      node_id: node.id,
      credential_type: "thingspeak_read_key",
      ciphertext: enc.ciphertext,
      iv: enc.iv,
      auth_tag: enc.authTag,
      key_version: enc.keyVersion,
      masked_hint: enc.maskedHint,
      created_by: ctx.userId,
    });
  }
  if (data.writeApiKey.trim()) {
    const enc = encryptCredential(data.writeApiKey.trim());
    credsToInsert.push({
      node_id: node.id,
      credential_type: "thingspeak_write_key",
      ciphertext: enc.ciphertext,
      iv: enc.iv,
      auth_tag: enc.authTag,
      key_version: enc.keyVersion,
      masked_hint: enc.maskedHint,
      created_by: ctx.userId,
    });
  }
  if (data.wifiPassword.trim()) {
    const enc = encryptCredential(data.wifiPassword.trim());
    credsToInsert.push({
      node_id: node.id,
      credential_type: "wifi_password",
      ciphertext: enc.ciphertext,
      iv: enc.iv,
      auth_tag: enc.authTag,
      key_version: enc.keyVersion,
      masked_hint: enc.maskedHint,
      created_by: ctx.userId,
    });
  }
  if (credsToInsert.length > 0) {
    await admin.from("encrypted_api_credentials").insert(credsToInsert);
  }

  // Save dynamic parameter mappings
  if (data.parameters.length > 0) {
    await admin.from("node_parameters").insert(
      data.parameters.map((p, idx) => ({
        node_id: node.id,
        field_key: p.fieldKey,
        parameter_key: p.parameterKey,
        display_name: p.displayName,
        unit: p.unit,
        display_order: idx,
      }))
    );
  }

  // Save firmware / hardware / sensors / repo metadata
  await admin.from("node_firmware").insert({
    node_id: node.id,
    hardware_model: resolvedHardware,
    sensors: resolvedSensors,
    repo_url: resolvedRepoUrl,
    updated_by: ctx.userId,
  });

  await recordAuditLog({
    actorId: ctx.userId,
    actorEmail: ctx.email,
    actorRole: ctx.profile.role,
    action: "NODE_REGISTERED",
    targetType: "node",
    targetId: node.id,
    details: { node_code: nodeCode, data_source: data.dataSource },
  });

  // Initial sync if ThingSpeak & enabled
  if (data.isEnabled && data.dataSource === "thingspeak" && data.channelId.trim()) {
    await syncNodeFromSource(node.id, 25);
  }

  return apiSuccess({ node }, 201);
}
