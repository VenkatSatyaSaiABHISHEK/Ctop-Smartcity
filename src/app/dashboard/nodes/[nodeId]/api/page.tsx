import { notFound } from "next/navigation";
import { getEffectiveNodePermissions, requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { NodeHeaderTabs } from "@/components/nodes/NodeHeaderTabs";
import { JsonApiViewer } from "@/components/nodes/JsonApiViewer";
import { fetchLiveReadingsForNode } from "@/lib/iot/live-readings";
import { DEMO_NODES, getDemoReadingsForNode, isDemoMode } from "@/lib/demo/mock-store";
import type { NodeRecord } from "@/types/database";

export default async function NodeApiPage({
  params,
}: {
  params: Promise<{ nodeId: string }>;
}) {
  const ctx = await requirePageAuth();
  const { nodeId } = await params;

  if (isDemoMode()) {
    const demoNode = DEMO_NODES.find((n) => n.id === nodeId);
    if (!demoNode) notFound();
    const latestDemo = getDemoReadingsForNode(demoNode.id)[0] ?? null;
    const initialPayload = {
      success: true,
      node_id: demoNode.node_code,
      category: demoNode.category?.slug ?? null,
      timestamp: latestDemo?.recorded_at ?? null,
      ingested_at: latestDemo?.ingested_at ?? null,
      data: latestDemo?.values ?? {},
    };
    return (
      <div className="space-y-6">
        <NodeHeaderTabs node={demoNode} canConfigure={true} canViewDocs={true} />
        <JsonApiViewer
          nodeId={demoNode.id}
          nodeCode={demoNode.node_code}
          initialPayload={initialPayload}
          canRevealReadKey={false}
          canRevealWriteKey={false}
          maskedCredentials={[
            { credential_type: "thingspeak_read_key", masked_hint: "••••••••9X4K" },
            { credential_type: "thingspeak_write_key", masked_hint: "••••••••2M8P" },
          ]}
        />
      </div>
    );
  }

  const admin = createAdminClient();
  const { data: node } = await admin
    .from("nodes")
    .select("*, category:categories(*)")
    .eq("id", nodeId)
    .is("deleted_at", null)
    .maybeSingle<NodeRecord>();

  if (!node) notFound();

  const perms = await getEffectiveNodePermissions(
    ctx.userId,
    ctx.profile.role,
    node.id,
    node.category_id
  );
  if (!perms.canView || (!perms.canViewDocs && ctx.profile.role !== "super_admin")) {
    notFound();
  }

  const [liveReadings, { data: maskedCreds }] = await Promise.all([
    fetchLiveReadingsForNode(node.id, { results: 1 }).catch(() => []),
    admin
      .from("encrypted_api_credentials")
      .select("credential_type, masked_hint")
      .eq("node_id", node.id),
  ]);
  const latest = liveReadings[0] ?? null;

  const initialPayload = {
    success: true,
    node_id: node.node_code,
    category: node.category?.slug ?? null,
    timestamp: latest?.recorded_at ?? null,
    ingested_at: latest?.ingested_at ?? null,
    data: latest?.values ?? {},
  };

  return (
    <div className="space-y-6">
      <NodeHeaderTabs
        node={node}
        canConfigure={perms.canConfigure || ctx.profile.role === "super_admin"}
        canViewDocs={true}
      />
      <JsonApiViewer
        nodeId={node.id}
        nodeCode={node.node_code}
        initialPayload={initialPayload}
        canRevealReadKey={perms.canRevealReadKey || ctx.profile.role === "super_admin"}
        canRevealWriteKey={perms.canRevealWriteKey || ctx.profile.role === "super_admin"}
        maskedCredentials={maskedCreds ?? []}
      />
    </div>
  );
}
