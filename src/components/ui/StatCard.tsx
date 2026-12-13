import type { ReactNode } from "react";

export function StatCard({
  label,
  value,
  subtext,
  icon,
  tone = "default",
}: {
  label: string;
  value: string | number;
  subtext?: string;
  icon: ReactNode;
  tone?: "default" | "success" | "warning" | "danger" | "primary";
}) {
  const cardShade = {
    default: "bg-gradient-to-br from-white via-white to-[#F1F5F9]/80",
    primary: "bg-gradient-to-br from-white via-white to-[#EFF6FF]",
    success: "bg-gradient-to-br from-white via-white to-[#F0FDF4]",
    warning: "bg-gradient-to-br from-white via-white to-[#FFFBEB]",
    danger: "bg-gradient-to-br from-white via-white to-[#FEF2F2]",
  }[tone];

  const iconTone = {
    default: "bg-[#F8FAFC] text-[#64748B] border-[#E5E7EB]",
    primary: "bg-[#2563EB]/10 text-[#2563EB] border-[#2563EB]/20",
    success: "bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/20",
    warning: "bg-[#D97706]/10 text-[#D97706] border-[#D97706]/20",
    danger: "bg-[#DC2626]/10 text-[#DC2626] border-[#DC2626]/20",
  }[tone];

  return (
    <div
      className={`rounded-xl border border-[#E5E7EB] p-4 shadow-xs hover:shadow-sm transition-shadow ${cardShade}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[#64748B]">{label}</p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-[#111827]">{value}</p>
          {subtext && <p className="mt-1 text-xs text-[#64748B]">{subtext}</p>}
        </div>
        <div
          className={`h-10 w-10 rounded-lg border flex items-center justify-center shrink-0 ${iconTone}`}
        >
          {icon}
        </div>
      </div>
    </div>
  );
}
