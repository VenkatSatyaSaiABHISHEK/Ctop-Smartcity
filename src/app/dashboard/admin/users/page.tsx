import { revalidatePath } from "next/cache";
import { recordAuditLog, requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { AdminUsersClient } from "@/components/admin/AdminUsersClient";
import { DEMO_USERS, isDemoMode } from "@/lib/demo/mock-store";
import type { Profile, UserRole } from "@/types/database";

export default async function AdminUsersPage() {
  await requirePageAuth(["super_admin"]);
  const users = isDemoMode()
    ? DEMO_USERS
    : (
        await createAdminClient()
          .from("profiles")
          .select("*")
          .order("created_at", { ascending: false })
          .returns<Profile[]>()
      ).data;

  async function createUserAction(formData: FormData) {
    "use server";
    const actor = await requirePageAuth(["super_admin"]);
    const email = String(formData.get("email") || "").trim().toLowerCase();
    const fullName = String(formData.get("full_name") || "").trim();
    const password = String(formData.get("password") || "");
    const role = String(formData.get("role") || "admin") as UserRole;

    if (!email || password.length < 8) {
      return { ok: false, message: "Valid email and password (min 8 chars) are required." };
    }

    const db = createAdminClient();
    const { data: created, error } = await db.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName, role },
    });

    if (error || !created.user) {
      return { ok: false, message: error?.message || "Failed to create user." };
    }

    await db.from("profiles").upsert({
      id: created.user.id,
      email,
      full_name: fullName,
      role,
      status: "active",
    });

    await recordAuditLog({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.profile.role,
      action: "USER_CREATED",
      targetType: "user",
      targetId: created.user.id,
      details: { email, role },
    });

    revalidatePath("/dashboard/admin/users");
    return { ok: true, message: `Created account for ${email}.` };
  }

  async function toggleUserStatusAction(formData: FormData) {
    "use server";
    const actor = await requirePageAuth(["super_admin"]);
    const userId = String(formData.get("user_id") || "");
    const email = String(formData.get("email") || "");
    const nextStatus = String(formData.get("next_status") || "suspended");
    if (!userId || userId === actor.userId) {
      return { ok: false, message: "Cannot modify your own active session." };
    }

    const db = createAdminClient();
    await db.from("profiles").update({ status: nextStatus }).eq("id", userId);

    if (nextStatus === "suspended") {
      await db.auth.admin.signOut(userId, "global").catch(() => {});
    }

    await recordAuditLog({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.profile.role,
      action: nextStatus === "suspended" ? "USER_SUSPENDED" : "USER_ACTIVATED",
      targetType: "user",
      targetId: userId,
    });

    revalidatePath("/dashboard/admin/users");
    return {
      ok: true,
      message:
        nextStatus === "suspended"
          ? `Suspended ${email || "user"} and revoked sessions.`
          : `Activated ${email || "user"}.`,
    };
  }

  async function deleteUserAction(formData: FormData) {
    "use server";
    const actor = await requirePageAuth(["super_admin"]);
    const userId = String(formData.get("user_id") || "");
    const email = String(formData.get("email") || "");
    if (!userId || userId === actor.userId) {
      return { ok: false, message: "Cannot delete your own account." };
    }

    const db = createAdminClient();
    await db.auth.admin.deleteUser(userId);
    await db.from("profiles").delete().eq("id", userId);

    await recordAuditLog({
      actorId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.profile.role,
      action: "USER_DELETED",
      targetType: "user",
      targetId: userId,
    });

    revalidatePath("/dashboard/admin/users");
    return { ok: true, message: `Deleted user ${email || userId}.` };
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#111827]">User Management</h1>
        <p className="mt-1 text-sm text-[#64748B]">
          Create authorized accounts, assign roles, suspend access, and revoke active sessions.
        </p>
      </div>

      <AdminUsersClient
        users={users ?? []}
        createUserAction={createUserAction}
        toggleUserStatusAction={toggleUserStatusAction}
        deleteUserAction={deleteUserAction}
      />
    </div>
  );
}
