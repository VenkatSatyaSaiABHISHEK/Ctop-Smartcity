import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getEffectiveNodePermissions, recordAuditLog, requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { encryptCredential } from "@/lib/crypto/credentials";
import { validateSafeExternalUrl } from "@/lib/security/url-validator";
import { NodeHeaderTabs } from "@/components/nodes/NodeHeaderTabs";
import { FirmwareUploadBox } from "@/components/nodes/FirmwareUploadBox";
import { DEMO_FIRMWARE, DEMO_NODES, isDemoMode } from "@/lib/demo/mock-store";
import type { NodeFirmware, NodeRecord } from "@/types/database";

export default async function NodeSettingsPage({
  params,
}: {
  params: Promise<{ nodeId: string }>;
}) {
  const ctx = await requirePageAuth();
  const { nodeId } = await params;

  let node: NodeRecord | null = null;
  let firmware: NodeFirmware | null = null;
  let canViewDocs = true;

  if (isDemoMode()) {
    node = DEMO_NODES.find((n) => n.id === nodeId) ?? null;
    if (!node) notFound();
    firmware = DEMO_FIRMWARE[node.id] ?? null;
  } else {
    const admin = createAdminClient();
    const { data: nodeRow } = await admin
      .from("nodes")
      .select("*, category:categories(*)")
      .eq("id", nodeId)
      .is("deleted_at", null)
      .maybeSingle<NodeRecord>();

    if (!nodeRow) notFound();
    node = nodeRow;

    const perms = await getEffectiveNodePermissions(
      ctx.userId,
      ctx.profile.role,
      node.id,
      node.category_id
    );
    if (!perms.canConfigure && ctx.profile.role !== "super_admin") {
      notFound();
    }
    canViewDocs = perms.canViewDocs || ctx.profile.role === "super_admin";

    const { data: fwRow } = await admin
      .from("node_firmware")
      .select("*")
      .eq("node_id", node.id)
      .maybeSingle<NodeFirmware>();
    firmware = fwRow;
  }

  async function updateNodeAction(formData: FormData) {
    "use server";
    const actor = await requirePageAuth();
    const actorPerms = await getEffectiveNodePermissions(actor.userId, actor.profile.role, nodeId);
    if (!actorPerms.canConfigure && actor.profile.role !== "super_admin") {
      throw new Error("Unauthorized");
    }

    const name = String(formData.get("name") || "").trim();
    const location = String(formData.get("location") || "").trim();
    const wifiSsid = String(formData.get("wifi_ssid") || "").trim();
    const expectedInterval = Math.max(10, Number(formData.get("expected_interval_seconds") || 60));
    const dashboardUrlRaw = String(formData.get("dashboard_url") || "").trim();
    const isEnabled = formData.get("is_enabled") === "on";
    const newReadKey = String(formData.get("new_read_key") || "").trim();
    const newWriteKey = String(formData.get("new_write_key") || "").trim();

    const hardwareModel = String(formData.get("hardware_model") || "").trim() || "ESP32-WROOM-32";
    const mcuArchitecture = String(formData.get("mcu_architecture") || "").trim() || "Xtensa LX6";
    const firmwareVersion = String(formData.get("firmware_version") || "").trim() || "1.0.0";
    const repoUrlRaw = String(formData.get("repo_url") || "").trim();
    const notes = String(formData.get("notes") || "").trim();
    const sensorsRaw = String(formData.get("sensors") || "");
    const sensorsList = sensorsRaw
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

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

    const db = createAdminClient();
    await db
      .from("nodes")
      .update({
        name: name || node?.name,
        location,
        hardware_type: hardwareModel,
        wifi_ssid: wifiSsid,
        expected_interval_seconds: expectedInterval,
        dashboard_url: safeDashboardUrl,
        is_enabled: isEnabled,
        status: isEnabled ? node?.status : "disabled",
      })
      .eq("id", nodeId);

    await db.from("node_firmware").upsert(
      {
        node_id: nodeId,
        hardware_model: hardwareModel,
        mcu_architecture: mcuArchitecture,
        firmware_version: firmwareVersion,
        sensors: sensorsList,
        repo_url: safeRepoUrl,
        notes,
        updated_by: actor.userId,
      },
      { onConflict: "node_id" }
    );

    if (actor.profile.role === "super_admin" && newReadKey) {
      const enc = encryptCredential(newReadKey);
      await db.from("encrypted_api_credentials").upsert(
        {
          node_id: nodeId,
          credential_type: "thingspeak_read_key",
          ciphertext: enc.ciphertext,
          iv: enc.iv,
          auth_tag: enc.authTag,
          key_version: enc.keyVersion,
          masked_hint: enc.maskedHint,
          rotated_at: new Date().toISOString(),
          created_by: actor.userId,
        },
        { onConflict: "node_id,credential_type" }
      );
    }

    if (actor.profile.role === "super_admin" && newWriteKey) {
      const enc = encryptCredential(newWriteKey);
      await db.from("encrypted_api_credentials").upsert(
        {
          node_id: nodeId,
          credential_type: "thingspeak_write_key",
          ciphertext: enc.ciphertext,
          iv: enc.iv,
          auth_tag: enc.authTag,
          key_version: enc.keyVersion,
          masked_hint: enc.maskedHint,
          rotated_at: new Date().toISOString(),
          created_by: actor.userId,
        },
        { onConflict: "node_id,credential_type" }
      );
    }

    await recordAuditLog({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.profile.role,
      action: newReadKey || newWriteKey ? "NODE_CREDENTIALS_ROTATED" : "NODE_UPDATED",
      targetType: "node",
      targetId: nodeId,
      details: { is_enabled: isEnabled, expected_interval_seconds: expectedInterval },
    });

    revalidatePath(`/dashboard/nodes/${nodeId}`);
    redirect(`/dashboard/nodes/${nodeId}/settings`);
  }

  return (
    <div className="space-y-6">
      <NodeHeaderTabs
        node={node}
        canConfigure={true}
        canViewDocs={canViewDocs}
      />

      <form
        action={updateNodeAction}
        className="rounded-xl border border-[#E5E7EB] bg-white p-6 shadow-xs space-y-5 max-w-2xl"
      >
        <h2 className="text-base font-semibold text-[#111827]">Node Configuration</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#111827]">Node Name</label>
            <input
              name="name"
              defaultValue={node.name}
              required
              className="mt-1 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#111827]">Location</label>
            <input
              name="location"
              defaultValue={node.location}
              className="mt-1 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#111827]">
              Area Wi-Fi Network (SSID)
            </label>
            <input
              name="wifi_ssid"
              defaultValue={node.wifi_ssid || ""}
              placeholder="e.g. KIET-SmartCity-AP1"
              className="mt-1 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#111827]">
              Expected Interval (seconds)
            </label>
            <input
              name="expected_interval_seconds"
              type="number"
              min={10}
              defaultValue={node.expected_interval_seconds}
              className="mt-1 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#111827]">
              External Dashboard URL
            </label>
            <input
              name="dashboard_url"
              type="url"
              defaultValue={node.dashboard_url || ""}
              placeholder="https://..."
              className="mt-1 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm text-[#111827]">
          <input
            type="checkbox"
            name="is_enabled"
            defaultChecked={node.is_enabled}
            className="h-4 w-4 rounded border-[#E5E7EB]"
          />
          Node Enabled (allow scheduled polling)
        </label>

        {/* Hardware, Sensors & Code Settings */}
        <div className="pt-4 border-t border-[#E5E7EB] space-y-4">
          <h3 className="text-sm font-semibold text-[#111827]">
            Hardware, Sensors &amp; Firmware Details
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#111827]">
                Microcontroller / Board
              </label>
              <input
                name="hardware_model"
                defaultValue={firmware?.hardware_model || node.hardware_type}
                placeholder="ESP32-WROOM-32"
                className="mt-1 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#111827]">
                MCU Architecture
              </label>
              <input
                name="mcu_architecture"
                defaultValue={firmware?.mcu_architecture || "Xtensa LX6"}
                placeholder="Xtensa LX6"
                className="mt-1 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#111827]">
                Firmware Version
              </label>
              <input
                name="firmware_version"
                defaultValue={firmware?.firmware_version || "1.0.0"}
                placeholder="1.0.0"
                className="mt-1 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#111827]">
              Attached Sensors (comma-separated)
            </label>
            <input
              name="sensors"
              defaultValue={(firmware?.sensors ?? []).join(", ")}
              placeholder="PMS5003, DHT22, JSN-SR04T"
              className="mt-1 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#111827]">
              GitHub / Firmware Repository URL
            </label>
            <input
              name="repo_url"
              type="url"
              defaultValue={firmware?.repo_url || ""}
              placeholder="https://github.com/..."
              className="mt-1 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#111827]">
              Hardware &amp; Wiring Notes
            </label>
            <textarea
              name="notes"
              rows={3}
              defaultValue={firmware?.notes || ""}
              placeholder="Pin connections, calibration notes, power supply details..."
              className="mt-1 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm"
            />
          </div>
        </div>

        {ctx.profile.role === "super_admin" && (
          <div className="pt-4 border-t border-[#E5E7EB] space-y-4">
            <h3 className="text-sm font-semibold text-[#111827]">
              Rotate Encrypted API Credentials
            </h3>
            <p className="text-xs text-[#64748B]">
              Leave blank to keep existing AES-256-GCM encrypted credentials unchanged.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#111827]">
                  New ThingSpeak Read API Key
                </label>
                <input
                  name="new_read_key"
                  type="password"
                  autoComplete="off"
                  placeholder="Enter new Read API Key"
                  className="mt-1 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#111827]">
                  New ThingSpeak Write API Key
                </label>
                <input
                  name="new_write_key"
                  type="password"
                  autoComplete="off"
                  placeholder="Enter new Write API Key"
                  className="mt-1 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>
        )}

        <div className="pt-2">
          <button
            type="submit"
            className="rounded-xl bg-[#2563EB] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1D4ED8] transition"
          >
            Save Configuration
          </button>
        </div>
      </form>

      <div className="max-w-2xl">
        <FirmwareUploadBox
          nodeId={node.id}
          canConfigure={true}
          archiveName={(firmware as { firmware_archive_name?: string | null } | null)?.firmware_archive_name}
        />
      </div>
    </div>
  );
}
