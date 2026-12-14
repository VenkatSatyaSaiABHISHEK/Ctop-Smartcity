import { requirePageAuth } from "@/lib/auth/session";
import { RoleBadge } from "@/components/ui/StatusBadge";

export default async function SettingsPage() {
  const ctx = await requirePageAuth();

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#111827]">Account Settings</h1>
        <p className="mt-1 text-sm text-[#64748B]">
          Your authenticated K-TOP operator profile and access level.
        </p>
      </div>

      <div className="rounded-xl border border-[#E5E7EB] bg-white p-6 shadow-xs space-y-4 text-sm">
        <div className="flex items-center justify-between py-2 border-b border-[#E5E7EB]">
          <span className="text-[#64748B]">Full Name</span>
          <span className="font-medium text-[#111827]">{ctx.profile.full_name || "—"}</span>
        </div>
        <div className="flex items-center justify-between py-2 border-b border-[#E5E7EB]">
          <span className="text-[#64748B]">Email Address</span>
          <span className="font-mono text-xs text-[#111827]">{ctx.email}</span>
        </div>
        <div className="flex items-center justify-between py-2 border-b border-[#E5E7EB]">
          <span className="text-[#64748B]">Assigned Role</span>
          <RoleBadge role={ctx.profile.role} />
        </div>
        <div className="flex items-center justify-between py-2">
          <span className="text-[#64748B]">Account Status</span>
          <span className="rounded-full bg-[#16A34A]/10 px-2.5 py-0.5 text-xs font-medium text-[#16A34A]">
            {ctx.profile.status}
          </span>
        </div>
      </div>
    </div>
  );
}
