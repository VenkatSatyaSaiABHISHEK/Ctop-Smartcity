import { requirePageAuth } from "@/lib/auth/session";
import { DashboardShell } from "@/components/layout/DashboardShell";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await requirePageAuth();

  return <DashboardShell profile={ctx.profile}>{children}</DashboardShell>;
}
