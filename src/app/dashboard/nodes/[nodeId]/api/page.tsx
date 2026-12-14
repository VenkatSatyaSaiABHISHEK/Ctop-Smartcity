import { notFound } from "next/navigation";
import { getEffectiveNodePermissions, requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { NodeHeaderTabs } from "@/components/nodes/NodeHeaderTabs";
import { JsonApiViewer } from "@/components/nodes/JsonApiViewer";
import {
  ExternalReadApiKeysCard,
  type ReadApiKeyItem,
} from "@/components/nodes/ExternalReadApiKeysCard";
import { decryptReadApiKey, type NodeReadApiKeyRecord } from "@/lib/api/read-keys";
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

  const isSuperAdmin = ctx.profile.role === "super_admin";

  const [liveReadings, { data: maskedCreds }, readKeysRes] = await Promise.all([
    fetchLiveReadingsForNode(node.id, { results: 1 }).catch(() => []),
    admin
      .from("encrypted_api_credentials")
      .select("credential_type, masked_hint")
      .eq("node_id", node.id),
    isSuperAdmin
      ? admin
          .from("node_read_api_keys")
          .select("*")
          .eq("node_id", node.id)
          .eq("is_active", true)
          .is("revoked_at", null)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as NodeReadApiKeyRecord[] }),
  ]);
  const latest = liveReadings[0] ?? null;

  const initialReadKeys: ReadApiKeyItem[] = isSuperAdmin
    ? ((readKeysRes.data ?? []) as NodeReadApiKeyRecord[]).map((row) => {
        let rawKey = "";
        try {
          rawKey = decryptReadApiKey(row);
        } catch {
          rawKey = "";
        }
        return {
          id: row.id,
          node_id: row.node_id,
          node_code: node.node_code,
          node_name: node.name,
          location: node.location ?? null,
          label: row.label,
          key_prefix: row.key_prefix,
          raw_key: rawKey,
          last_used_at: row.last_used_at,
          created_at: row.created_at,
        };
      })
    : [];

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
        canConfigure={perms.canConfigure || isSuperAdmin}
        canViewDocs={true}
      />
      {isSuperAdmin && (
        <ExternalReadApiKeysCard
          nodeId={node.id}
          nodeCode={node.node_code}
          nodeLocation={node.location ?? null}
          initialKeys={initialReadKeys}
        />
      )}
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
