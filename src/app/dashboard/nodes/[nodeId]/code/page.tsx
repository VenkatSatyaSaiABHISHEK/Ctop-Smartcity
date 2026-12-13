import { notFound } from "next/navigation";
import { Cpu, ExternalLink, FileCode2, GitBranch, Radio } from "lucide-react";
import { getEffectiveNodePermissions, requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { NodeHeaderTabs } from "@/components/nodes/NodeHeaderTabs";
import { FirmwareUploadBox } from "@/components/nodes/FirmwareUploadBox";
import { DEMO_FIRMWARE, DEMO_NODES, DEMO_PARAMETERS, isDemoMode } from "@/lib/demo/mock-store";
import type { NodeFirmware, NodeParameter, NodeRecord } from "@/types/database";

function isSafeRepoUrl(url?: string | null): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export default async function NodeCodeDocsPage({
  params,
}: {
  params: Promise<{ nodeId: string }>;
}) {
  const ctx = await requirePageAuth();
  const { nodeId } = await params;

  let node: NodeRecord | null = null;
  let canConfigure = true;
  let firmware: NodeFirmware | null = null;
  let parameters: NodeParameter[] = [];

  if (isDemoMode()) {
    node = DEMO_NODES.find((n) => n.id === nodeId) ?? null;
    if (!node) notFound();
    firmware = DEMO_FIRMWARE[node.id] ?? null;
    parameters = DEMO_PARAMETERS.filter((p) => p.node_id === node!.id);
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
    if (!perms.canView || (!perms.canViewDocs && ctx.profile.role !== "super_admin")) {
      notFound();
    }
    canConfigure = perms.canConfigure || ctx.profile.role === "super_admin";

    const [{ data: fw }, { data: paramsList }] = await Promise.all([
      admin.from("node_firmware").select("*").eq("node_id", node.id).maybeSingle<NodeFirmware>(),
      admin
        .from("node_parameters")
        .select("*")
        .eq("node_id", node.id)
        .eq("is_active", true)
        .order("display_order", { ascending: true })
        .returns<NodeParameter[]>(),
    ]);
    firmware = fw;
    parameters = paramsList ?? [];
  }

  const samplePayload: Record<string, unknown> = {
    node_id: node.node_code,
    interval_seconds: node.expected_interval_seconds,
    fields: Object.fromEntries(
      parameters.map((p) => [p.field_key, `${p.parameter_key} (${p.unit || p.data_type})`])
    ),
  };

  return (
    <div className="space-y-6">
      <NodeHeaderTabs
        node={node}
        canConfigure={canConfigure}
        canViewDocs={true}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-[#2563EB]" />
            <h2 className="text-sm font-semibold text-[#111827]">Hardware &amp; Firmware</h2>
          </div>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3">
              <dt className="text-[#64748B]">Hardware Model</dt>
              <dd className="mt-1 font-semibold text-[#111827]">
                {firmware?.hardware_model || node.hardware_type}
              </dd>
            </div>
            <div className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3">
              <dt className="text-[#64748B]">MCU Architecture</dt>
              <dd className="mt-1 font-semibold text-[#111827]">
                {firmware?.mcu_architecture || "Xtensa LX6 / ESP32"}
              </dd>
            </div>
            <div className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3">
              <dt className="text-[#64748B]">Firmware Version</dt>
              <dd className="mt-1 font-mono font-semibold text-[#111827]">
                {firmware?.firmware_version || "1.0.0"}
              </dd>
            </div>
            <div className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3">
              <dt className="text-[#64748B]">Communication Interval</dt>
              <dd className="mt-1 font-semibold text-[#111827]">
                Every {node.expected_interval_seconds} seconds
              </dd>
            </div>
          </dl>

          <div>
            <p className="text-xs font-medium text-[#64748B] mb-2">Attached Sensors</p>
            {firmware?.sensors && firmware.sensors.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {firmware.sensors.map((sensor) => (
                  <span
                    key={sensor}
                    className="rounded-full border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-1 text-xs font-medium text-[#111827]"
                  >
                    {sensor}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#64748B]">No sensor list documented yet.</p>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-[#2563EB]" />
            <h2 className="text-sm font-semibold text-[#111827]">Source Repository &amp; Code</h2>
          </div>

          {isSafeRepoUrl(firmware?.repo_url) ? (
            <div className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#111827]">GitHub / PlatformIO Repository</p>
                <p className="truncate text-xs font-mono text-[#64748B] mt-0.5">
                  {firmware.repo_url}
                </p>
              </div>
              <a
                href={firmware.repo_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] shrink-0"
              >
                Open Repo <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-[#E5E7EB] bg-[#F8FAFC] p-4 text-xs text-[#64748B]">
              No firmware repository URL linked yet. A Super Admin can configure it in Node Settings.
            </div>
          )}

          {firmware?.code_file_path && (
            <div className="flex items-center gap-2 text-xs text-[#64748B]">
              <FileCode2 className="h-4 w-4" />
              <span>Entrypoint:</span>
              <code className="rounded bg-[#F8FAFC] px-2 py-0.5 font-mono text-[#111827]">
                {firmware.code_file_path}
              </code>
            </div>
          )}

          <FirmwareUploadBox
            nodeId={node.id}
            canConfigure={canConfigure}
            archiveName={(firmware as { firmware_archive_name?: string | null } | null)?.firmware_archive_name}
          />

          {firmware?.notes && (
            <div className="rounded-lg border border-[#E5E7EB] p-3 text-xs text-[#111827] whitespace-pre-wrap">
              {firmware.notes}
            </div>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs space-y-3">
        <div className="flex items-center gap-2">
          <Radio className="h-4 w-4 text-[#2563EB]" />
          <h2 className="text-sm font-semibold text-[#111827]">API Integration &amp; Field Mapping</h2>
        </div>
        <p className="text-xs text-[#64748B]">
          Sample normalized payload structure and upstream field mapping for{" "}
          <span className="font-mono font-semibold text-[#111827]">{node.node_code}</span>:
        </p>
        <pre className="overflow-x-auto rounded-xl bg-[#0F172A] p-4 text-xs font-mono text-slate-100">
          {JSON.stringify(samplePayload, null, 2)}
        </pre>
      </div>
    </div>
  );
}
