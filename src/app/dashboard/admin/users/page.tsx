import { revalidatePath } from "next/cache";
import { recordAuditLog, requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/server";
import { RoleBadge } from "@/components/ui/StatusBadge";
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
    const role = String(formData.get("role") || "viewer") as UserRole;

    if (!email || password.length < 8) return;

    const db = createAdminClient();
    const { data: created, error } = await db.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName, role },
    });

    if (error || !created.user) {
      throw new Error(error?.message || "Failed to create user.");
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
  }

  async function toggleUserStatusAction(formData: FormData) {
    "use server";
    const actor = await requirePageAuth(["super_admin"]);
    const userId = String(formData.get("user_id") || "");
    const nextStatus = String(formData.get("next_status") || "suspended");
    if (!userId || userId === actor.userId) return;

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
  }

  async function deleteUserAction(formData: FormData) {
    "use server";
    const actor = await requirePageAuth(["super_admin"]);
    const userId = String(formData.get("user_id") || "");
    if (!userId || userId === actor.userId) return;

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
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#111827]">User Management</h1>
        <p className="mt-1 text-sm text-[#64748B]">
          Create authorized accounts, assign roles, suspend access, and revoke active sessions.
        </p>
      </div>

      {/* Create User Form */}
      <form
        action={createUserAction}
        className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs space-y-4"
      >
        <h2 className="text-sm font-semibold text-[#111827]">Provision New User</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            name="full_name"
            placeholder="Full Name"
            required
            className="rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm"
          />
          <input
            name="email"
            type="email"
            placeholder="user@organization.com"
            required
            className="rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm"
          />
          <input
            name="password"
            type="password"
            minLength={8}
            placeholder="Temporary password (min 8 chars)"
            required
            className="rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm"
          />
          <select
            name="role"
            defaultValue="admin"
            className="rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm bg-white"
          >
            <option value="admin">Admin (Data &amp; Monitoring Only)</option>
            <option value="super_admin">Super Admin (Full Access)</option>
          </select>
        </div>
        <button
          type="submit"
          className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition"
        >
          Create Authorized Account
        </button>
      </form>

      {/* Users Table */}
      <div className="rounded-xl border border-[#E5E7EB] bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F8FAFC] border-b border-[#E5E7EB] text-xs text-[#64748B]">
              <tr>
                <th className="px-5 py-3 font-medium">Name</th>
                <th className="px-5 py-3 font-medium">Email</th>
                <th className="px-5 py-3 font-medium">Role</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {(users ?? []).map((u) => (
                <tr key={u.id} className="hover:bg-[#F8FAFC]">
                  <td className="px-5 py-3 font-medium text-[#111827]">
                    {u.full_name || "—"}
                  </td>
                  <td className="px-5 py-3 text-xs text-[#64748B]">{u.email}</td>
                  <td className="px-5 py-3">
                    <RoleBadge role={u.role} />
                  </td>
                  <td className="px-5 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        u.status === "active"
                          ? "bg-[#16A34A]/10 text-[#16A34A]"
                          : "bg-[#DC2626]/10 text-[#DC2626]"
                      }`}
                    >
                      {u.status}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-right space-x-3">
                    <form action={toggleUserStatusAction} className="inline">
                      <input type="hidden" name="user_id" value={u.id} />
                      <input
                        type="hidden"
                        name="next_status"
                        value={u.status === "active" ? "suspended" : "active"}
                      />
                      <button
                        type="submit"
                        className="text-xs font-medium text-[#2563EB] hover:underline"
                      >
                        {u.status === "active" ? "Suspend & Revoke" : "Activate"}
                      </button>
                    </form>
                    {u.role !== "super_admin" && (
                      <form action={deleteUserAction} className="inline">
                        <input type="hidden" name="user_id" value={u.id} />
                        <button
                          type="submit"
                          className="text-xs font-medium text-[#DC2626] hover:underline"
                        >
                          Delete
                        </button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
