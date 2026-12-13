import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { DEMO_PROFILE, DEMO_VIEWER_PROFILE, isDemoMode } from "@/lib/demo/mock-store";
import type { Profile, UserNodePermission, UserRole } from "@/types/database";

export interface AuthenticatedContext {
  userId: string;
  email: string;
  profile: Profile;
}

/**
 * Retrieves the currently authenticated user and their active profile.
 * Returns null if unauthenticated or if the profile is suspended/missing.
 */
export async function getAuthenticatedContext(): Promise<AuthenticatedContext | null> {
  if (isDemoMode()) {
    const cookieStore = await cookies();
    const demoVal = cookieStore.get("ctop_demo_session")?.value;
    if (demoVal === "viewer") {
      return {
        userId: DEMO_VIEWER_PROFILE.id,
        email: DEMO_VIEWER_PROFILE.email,
        profile: DEMO_VIEWER_PROFILE,
      };
    }
    if (demoVal === "1" || demoVal === "super_admin") {
      return {
        userId: DEMO_PROFILE.id,
        email: DEMO_PROFILE.email,
        profile: DEMO_PROFILE,
      };
    }
    return null;
  }

  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  const admin = createAdminClient();
  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single<Profile>();

  if (profileError || !profile || profile.status !== "active") {
    return null;
  }

  return {
    userId: user.id,
    email: user.email || profile.email,
    profile,
  };
}

/**
 * Server Component guard: redirects to /login if not authenticated or suspended.
 */
export async function requirePageAuth(allowedRoles?: UserRole[]): Promise<AuthenticatedContext> {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    redirect("/login");
  }
  if (allowedRoles && !allowedRoles.includes(ctx.profile.role)) {
    redirect("/dashboard?error=forbidden");
  }
  return ctx;
}

/**
 * Checks whether a user has access to a category (super_admin, category permission, or node permission in that category).
 */
export async function canAccessCategory(userId: string, role: UserRole, categoryId: string): Promise<boolean> {
  if (role === "super_admin" || role === "admin") return true;

  const admin = createAdminClient();
  const { data: catPerm } = await admin
    .from("user_category_permissions")
    .select("id")
    .eq("user_id", userId)
    .eq("category_id", categoryId)
    .maybeSingle();

  if (catPerm) return true;

  const { data: nodePerm } = await admin
    .from("user_node_permissions")
    .select("id, nodes!inner(category_id, deleted_at)")
    .eq("user_id", userId)
    .eq("can_view", true)
    .eq("nodes.category_id", categoryId)
    .is("nodes.deleted_at", null)
    .limit(1);

  return Boolean(nodePerm && nodePerm.length > 0);
}

/**
 * Checks whether a user can access a specific node and returns their granular permissions.
 */
export async function getEffectiveNodePermissions(
  userId: string,
  role: UserRole,
  nodeId: string,
  categoryId?: string
): Promise<{
  canView: boolean;
  canConfigure: boolean;
  canViewDocs: boolean;
  canRevealReadKey: boolean;
  canRevealWriteKey: boolean;
}> {
  if (role === "super_admin") {
    return {
      canView: true,
      canConfigure: true,
      canViewDocs: true,
      canRevealReadKey: true,
      canRevealWriteKey: true,
    };
  }

  if (role === "admin") {
    return {
      canView: true,
      canConfigure: false,
      canViewDocs: true,
      canRevealReadKey: false,
      canRevealWriteKey: false,
    };
  }

  const admin = createAdminClient();
  let resolvedCategoryId = categoryId;
  if (!resolvedCategoryId) {
    const { data: nodeRow } = await admin
      .from("nodes")
      .select("category_id")
      .eq("id", nodeId)
      .is("deleted_at", null)
      .maybeSingle();
    if (!nodeRow) {
      return {
        canView: false,
        canConfigure: false,
        canViewDocs: false,
        canRevealReadKey: false,
        canRevealWriteKey: false,
      };
    }
    resolvedCategoryId = nodeRow.category_id;
  }

  const [{ data: nodePerm }, { data: catPerm }] = await Promise.all([
    admin
      .from("user_node_permissions")
      .select("*")
      .eq("user_id", userId)
      .eq("node_id", nodeId)
      .maybeSingle<UserNodePermission>(),
    admin
      .from("user_category_permissions")
      .select("can_manage")
      .eq("user_id", userId)
      .eq("category_id", resolvedCategoryId)
      .maybeSingle(),
  ]);

  const hasCatAccess = Boolean(catPerm);

  const canView = Boolean(nodePerm?.can_view || hasCatAccess);
  const canConfigure = Boolean(nodePerm?.can_configure);
  const canViewDocs = Boolean(nodePerm?.can_view_docs ?? hasCatAccess);

  return {
    canView,
    canConfigure,
    canViewDocs,
    canRevealReadKey: Boolean(nodePerm?.can_reveal_read_key) && role === "developer",
    canRevealWriteKey: Boolean(nodePerm?.can_reveal_write_key) && role === "developer",
  };
}

/**
 * Records an immutable audit log entry. Never logs secret values.
 */
export async function recordAuditLog(params: {
  actorId?: string | null;
  actorEmail?: string | null;
  actorRole?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  details?: Record<string, unknown>;
}) {
  try {
    const headerList = await headers();
    const ipAddress =
      headerList.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      headerList.get("x-real-ip") ||
      null;
    const userAgent = headerList.get("user-agent") || null;

    const admin = createAdminClient();
    await admin.from("audit_logs").insert({
      actor_id: params.actorId ?? null,
      actor_email: params.actorEmail ?? null,
      actor_role: params.actorRole ?? null,
      action: params.action,
      target_type: params.targetType,
      target_id: params.targetId ?? null,
      details: params.details ?? {},
      ip_address: ipAddress,
      user_agent: userAgent,
    });
  } catch (err) {
    console.error("Failed to write audit log:", err instanceof Error ? err.message : "unknown");
  }
}
