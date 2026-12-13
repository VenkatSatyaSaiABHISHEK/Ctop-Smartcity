"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, Trash2 } from "lucide-react";
import { RoleBadge } from "@/components/ui/StatusBadge";
import type { Profile, UserRole } from "@/types/database";

export function AdminUsersClient({
  users,
  createUserAction,
  toggleUserStatusAction,
  deleteUserAction,
}: {
  users: Profile[];
  createUserAction: (formData: FormData) => Promise<{ ok: boolean; message: string }>;
  toggleUserStatusAction: (formData: FormData) => Promise<{ ok: boolean; message: string }>;
  deleteUserAction: (formData: FormData) => Promise<{ ok: boolean; message: string }>;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  function runWithFeedback(
    key: string,
    fn: () => Promise<{ ok: boolean; message: string }>,
    onSuccess?: () => void
  ) {
    setActiveId(key);
    setToast(null);
    startTransition(async () => {
      try {
        const res = await fn();
        setToast({ type: res.ok ? "success" : "error", text: res.message });
        if (res.ok) {
          onSuccess?.();
          router.refresh();
        }
      } catch (err) {
        setToast({
          type: "error",
          text: err instanceof Error ? err.message : "Operation failed.",
        });
      } finally {
        setActiveId(null);
      }
    });
  }

  return (
    <div className="space-y-6">
      {toast && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-medium shadow-xs ${
            toast.type === "success"
              ? "border-[#16A34A]/30 bg-[#F0FDF4] text-[#16A34A]"
              : "border-[#DC2626]/30 bg-[#FEF2F2] text-[#DC2626]"
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {toast.text}
          </span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-[11px] underline ml-4"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Create User Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const fd = new FormData(form);
          runWithFeedback("create", () => createUserAction(fd), () => form.reset());
        }}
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
            defaultValue={"admin" as UserRole}
            className="rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm bg-white"
          >
            <option value="admin">Admin (Data &amp; Monitoring Only)</option>
            <option value="super_admin">Super Admin (Full Access)</option>
          </select>
        </div>
        <button
          type="submit"
          disabled={isPending && activeId === "create"}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60 transition"
        >
          {isPending && activeId === "create" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {isPending && activeId === "create"
            ? "Creating Account..."
            : "Create Authorized Account"}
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
              {users.map((u) => {
                const toggleKey = `toggle-${u.id}`;
                const delKey = `del-${u.id}`;
                return (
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
                      <button
                        type="button"
                        disabled={isPending && activeId === toggleKey}
                        onClick={() => {
                          const fd = new FormData();
                          fd.set("user_id", u.id);
                          fd.set("email", u.email);
                          fd.set("next_status", u.status === "active" ? "suspended" : "active");
                          runWithFeedback(toggleKey, () => toggleUserStatusAction(fd));
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline disabled:opacity-50"
                      >
                        {isPending && activeId === toggleKey && (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        )}
                        {isPending && activeId === toggleKey
                          ? "Updating..."
                          : u.status === "active"
                            ? "Suspend & Revoke"
                            : "Activate"}
                      </button>

                      {u.role !== "super_admin" && (
                        <button
                          type="button"
                          disabled={isPending && activeId === delKey}
                          onClick={() => {
                            const fd = new FormData();
                            fd.set("user_id", u.id);
                            fd.set("email", u.email);
                            runWithFeedback(delKey, () => deleteUserAction(fd));
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#DC2626] hover:underline disabled:opacity-50"
                        >
                          {isPending && activeId === delKey ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Trash2 className="h-3 w-3" />
                          )}
                          {isPending && activeId === delKey ? "Deleting..." : "Delete"}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
