import type { NodeStatus, UserRole } from "@/types/database";

const STATUS_STYLES: Record<NodeStatus, { label: string; classes: string; dot: string }> = {
  online: {
    label: "Online",
    classes: "bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/20",
    dot: "bg-[#16A34A]",
  },
  delayed: {
    label: "Delayed",
    classes: "bg-[#D97706]/10 text-[#D97706] border-[#D97706]/20",
    dot: "bg-[#D97706]",
  },
  offline: {
    label: "Offline",
    classes: "bg-[#64748B]/10 text-[#64748B] border-[#64748B]/20",
    dot: "bg-[#64748B]",
  },
  api_error: {
    label: "API Error",
    classes: "bg-[#DC2626]/10 text-[#DC2626] border-[#DC2626]/20",
    dot: "bg-[#DC2626]",
  },
  disabled: {
    label: "Disabled",
    classes: "bg-[#F8FAFC] text-[#94A3B8] border-[#E5E7EB]",
    dot: "bg-[#94A3B8]",
  },
};

export function NodeStatusBadge({ status }: { status: NodeStatus }) {
  const cfg = STATUS_STYLES[status] ?? STATUS_STYLES.offline;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${cfg.classes}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
      {cfg.label}
    </span>
  );
}

const ROLE_STYLES: Record<UserRole, { label: string; classes: string }> = {
  super_admin: {
    label: "Super Admin",
    classes: "bg-[#2563EB]/10 text-[#2563EB] border-[#2563EB]/20",
  },
  admin: {
    label: "Admin",
    classes: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  developer: {
    label: "Developer",
    classes: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  viewer: {
    label: "Viewer",
    classes: "bg-[#F8FAFC] text-[#64748B] border-[#E5E7EB]",
  },
};

export function RoleBadge({ role }: { role: UserRole }) {
  const cfg = ROLE_STYLES[role] ?? ROLE_STYLES.viewer;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${cfg.classes}`}
    >
      {cfg.label}
    </span>
  );
}
