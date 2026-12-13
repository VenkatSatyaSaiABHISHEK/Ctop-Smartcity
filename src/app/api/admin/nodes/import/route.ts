import { NextRequest } from "next/server";
import { getAuthenticatedContext, recordAuditLog } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { encryptCredential } from "@/lib/crypto/credentials";
import { testThingSpeakConnection } from "@/lib/iot/thingspeak";
import { validateSafeExternalUrl } from "@/lib/security/url-validator";
import { isDemoMode } from "@/lib/demo/mock-store";
import { apiError, apiSuccess } from "@/lib/api/response";

function parseCsvLines(text: string): string[][] {
  const rows: string[][] = [];
  const lines = text.replace(/\r\n/g, "\n").split("\n").filter((l) => l.trim().length > 0);
  for (const line of lines) {
    const cells: string[] = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === "," && !inQuotes) {
        cells.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    rows.push(cells);
  }
  return rows;
}

export async function POST(request: NextRequest) {
  const ctx = await getAuthenticatedContext();
  if (!ctx) return apiError("Authentication required.", 401, "UNAUTHORIZED");
  if (!["super_admin", "admin"].includes(ctx.profile.role)) {
    return apiError("Forbidden.", 403, "FORBIDDEN");
  }

  if (isDemoMode()) {
    return apiError(
      "Bulk import writes to Supabase PostgreSQL. Configure .env.local with Supabase credentials to import real nodes.",
      400,
      "DEMO_MODE_READONLY"
    );
  }

  let body: { csvText?: string; fieldSyncMode?: "keep_existing" | "sync_all" } = {};
  try {
    body = await request.json();
  } catch {
    return apiError("Invalid JSON body.", 400, "VALIDATION_ERROR");
  }

  const csvText = body.csvText || "";
  const fieldSyncMode = body.fieldSyncMode === "sync_all" ? "sync_all" : "keep_existing";
  const rows = parseCsvLines(csvText);

  if (rows.length < 2) {
    return apiError("Template must include a header row and at least one data row.", 400, "VALIDATION_ERROR");
  }

  const header = rows[0].map((h) => h.toLowerCase());
  const colIndex = (name: string) => header.indexOf(name);

  const admin = createAdminClient();
  const { data: categories } = await admin
    .from("categories")
    .select("id, slug, name")
    .is("deleted_at", null);

  const catBySlug = new Map((categories ?? []).map((c) => [c.slug.toLowerCase(), c]));

  const results: Array<{
    row: number;
    nodeCode: string;
    status: "imported" | "updated" | "error";
    thingSpeakConnected: boolean;
    discoveredFieldCount: number;
    existingFieldCount: number;
    schemaChangeNotice?: string;
    message: string;
  }> = [];

  for (let i = 1; i < rows.length; i += 1) {
    const r = rows[i];
    const get = (col: string) => {
      const idx = colIndex(col);
      return idx >= 0 ? (r[idx] ?? "").trim() : "";
    };

    const categorySlug = get("category_slug").toLowerCase();
    const nodeCode = get("node_code").toUpperCase();
    const nodeName = get("node_name");
    const location = get("location");
    const hardwareType = get("hardware_type") || "ESP32-WROOM-32";
    const channelId = get("channel_id");
    const readKey = get("read_api_key");
    const writeKey = get("write_api_key");
    const wifiSsid = get("wifi_ssid");
    const wifiPassword = get("wifi_password");
    const expectedInterval = Math.max(10, Number(get("expected_interval_seconds") || 60));
    const dashboardUrlRaw = get("dashboard_url");
    const repoUrlRaw = get("repo_url");

    const cat = catBySlug.get(categorySlug);
    if (!cat) {
      results.push({
        row: i + 1,
        nodeCode: nodeCode || "UNKNOWN",
        status: "error",
        thingSpeakConnected: false,
        discoveredFieldCount: 0,
        existingFieldCount: 0,
        message: `Category slug "${categorySlug}" not found. Create the category first.`,
      });
      continue;
    }

    if (!nodeCode || !nodeName) {
      results.push({
        row: i + 1,
        nodeCode: nodeCode || "MISSING",
        status: "error",
        thingSpeakConnected: false,
        discoveredFieldCount: 0,
        existingFieldCount: 0,
        message: "node_code and node_name are required.",
      });
      continue;
    }

    // Analyze ThingSpeak connection & discover fields
    let tsConnected = false;
    let discoveredFields: Array<{ fieldKey: string; label: string }> = [];
    if (channelId) {
      const testRes = await testThingSpeakConnection(channelId, readKey || null);
      tsConnected = testRes.ok;
      discoveredFields = testRes.discoveredFields.map((f) => ({
        fieldKey: f.fieldKey,
        label: f.label,
      }));
    }

    let safeDashboardUrl: string | null = null;
    if (dashboardUrlRaw) {
      const check = validateSafeExternalUrl(dashboardUrlRaw);
      if (check.valid) safeDashboardUrl = check.url;
    }

    let safeRepoUrl: string | null = null;
    if (repoUrlRaw) {
      const check = validateSafeExternalUrl(repoUrlRaw);
      if (check.valid) safeRepoUrl = check.url;
    }

    const { data: existingNode } = await admin
      .from("nodes")
      .select("id")
      .eq("node_code", nodeCode)
      .is("deleted_at", null)
      .maybeSingle();

    let nodeId = existingNode?.id;
    let existingFieldCount = 0;

    if (nodeId) {
      await admin
        .from("nodes")
        .update({
          name: nodeName,
          category_id: cat.id,
          location,
          hardware_type: hardwareType,
          wifi_ssid: wifiSsid,
          expected_interval_seconds: expectedInterval,
          dashboard_url: safeDashboardUrl,
        })
        .eq("id", nodeId);

      const { count } = await admin
        .from("node_parameters")
        .select("id", { count: "exact", head: true })
        .eq("node_id", nodeId);
      existingFieldCount = count ?? 0;
    } else {
      const { data: created, error: createErr } = await admin
        .from("nodes")
        .insert({
          node_code: nodeCode,
          name: nodeName,
          category_id: cat.id,
          location,
          hardware_type: hardwareType,
          wifi_ssid: wifiSsid,
          data_source: "thingspeak",
          expected_interval_seconds: expectedInterval,
          dashboard_url: safeDashboardUrl,
          status: tsConnected ? "online" : "offline",
          is_enabled: true,
          created_by: ctx.userId,
        })
        .select("id")
        .single();

      if (createErr || !created) {
        results.push({
          row: i + 1,
          nodeCode,
          status: "error",
          thingSpeakConnected: tsConnected,
          discoveredFieldCount: discoveredFields.length,
          existingFieldCount: 0,
          message: createErr?.message || "Failed to insert node.",
        });
        continue;
      }
      nodeId = created.id;
    }

    await admin.from("node_data_sources").upsert(
      {
        node_id: nodeId,
        source_type: "thingspeak",
        thingspeak_channel_id: channelId || null,
        poll_interval_seconds: Math.max(15, expectedInterval),
      },
      { onConflict: "node_id" }
    );

    if (safeRepoUrl) {
      await admin.from("node_firmware").upsert(
        {
          node_id: nodeId,
          hardware_model: hardwareType,
          repo_url: safeRepoUrl,
          updated_by: ctx.userId,
        },
        { onConflict: "node_id" }
      );
    }

    // Encrypt & upsert sensitive keys
    const credPairs: Array<{ type: string; val: string }> = [
      { type: "thingspeak_read_key", val: readKey },
      { type: "thingspeak_write_key", val: writeKey },
      { type: "wifi_password", val: wifiPassword },
    ];
    for (const pair of credPairs) {
      if (pair.val) {
        const enc = encryptCredential(pair.val);
        await admin.from("encrypted_api_credentials").upsert(
          {
            node_id: nodeId,
            credential_type: pair.type,
            ciphertext: enc.ciphertext,
            iv: enc.iv,
            auth_tag: enc.authTag,
            key_version: enc.keyVersion,
            masked_hint: enc.maskedHint,
            rotated_at: new Date().toISOString(),
            created_by: ctx.userId,
          },
          { onConflict: "node_id,credential_type" }
        );
      }
    }

    // Handle field schema diff (e.g. 4 existing fields vs 5 discovered fields)
    let schemaChangeNotice: string | undefined;
    if (discoveredFields.length > 0) {
      if (existingFieldCount === 0 || fieldSyncMode === "sync_all") {
        for (let idx = 0; idx < discoveredFields.length; idx += 1) {
          const df = discoveredFields[idx];
          const paramKey =
            df.label
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, "_")
              .replace(/^_|_$/g, "") || df.fieldKey;
          await admin.from("node_parameters").upsert(
            {
              node_id: nodeId,
              field_key: df.fieldKey,
              parameter_key: paramKey,
              display_name: df.label,
              display_order: idx,
              is_active: true,
            },
            { onConflict: "node_id,field_key" }
          );
        }
        if (existingFieldCount > 0 && existingFieldCount !== discoveredFields.length) {
          schemaChangeNotice = `Synced ${discoveredFields.length} ThingSpeak fields (previously ${existingFieldCount}).`;
        }
      } else if (existingFieldCount !== discoveredFields.length) {
        schemaChangeNotice = `Schema difference detected: Node has ${existingFieldCount} mapped fields, ThingSpeak has ${discoveredFields.length}. Kept existing ${existingFieldCount} fields (re-import with "Sync all fields" to update).`;
      }
    }

    results.push({
      row: i + 1,
      nodeCode,
      status: existingNode ? "updated" : "imported",
      thingSpeakConnected: tsConnected,
      discoveredFieldCount: discoveredFields.length,
      existingFieldCount,
      schemaChangeNotice,
      message: tsConnected
        ? `Connected & verified (${discoveredFields.length} fields detected)`
        : "Saved node (ThingSpeak connection not verified yet)",
    });
  }

  await recordAuditLog({
    actorId: ctx.userId,
    actorEmail: ctx.email,
    actorRole: ctx.profile.role,
    action: "BULK_NODES_IMPORTED",
    targetType: "node_batch",
    details: { totalRows: rows.length - 1, processed: results.length },
  });

  return apiSuccess({ results });
}
