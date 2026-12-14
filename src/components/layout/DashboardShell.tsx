"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronDown,
  Cpu,
  FolderKanban,
  HeartPulse,
  KeyRound,
  LayoutDashboard,
  Menu,
  ScrollText,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/types/database";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  roles?: Profile["role"][];
}

const PRIMARY_NAV: NavItem[] = [
  { label: "Overview", href: "/dashboard", icon: LayoutDashboard },
  { label: "Categories", href: "/dashboard/categories", icon: FolderKanban },
  { label: "Nodes", href: "/dashboard/nodes", icon: Cpu },
  { label: "System Health", href: "/dashboard/system-health", icon: HeartPulse },
  { label: "Settings", href: "/dashboard/settings", icon: Settings },
];

const ADMIN_NAV: NavItem[] = [
  { label: "Admin Console", href: "/dashboard/admin", icon: ShieldCheck, roles: ["super_admin"] },
  { label: "Users", href: "/dashboard/admin/users", icon: Users, roles: ["super_admin"] },
  { label: "Manage Categories", href: "/dashboard/admin/categories", icon: FolderKanban, roles: ["super_admin"] },
  { label: "Manage Nodes", href: "/dashboard/admin/nodes", icon: Cpu, roles: ["super_admin"] },
  { label: "Read API Keys", href: "/dashboard/admin/api-keys", icon: KeyRound, roles: ["super_admin"] },
  { label: "Permissions", href: "/dashboard/admin/permissions", icon: KeyRound, roles: ["super_admin"] },
  { label: "Audit Logs", href: "/dashboard/admin/audit-logs", icon: ScrollText, roles: ["super_admin"] },
  { label: "Security", href: "/dashboard/admin/security", icon: ShieldAlert, roles: ["super_admin"] },
];

export function DashboardShell({
  profile,
  children,
}: {
  profile: Profile;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [adminMenuOpen, setAdminMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const isDemoUser =
    profile.email === "demo-admin@ctop.local" || profile.email === "demo-viewer@ctop.local";

  async function handleSignOut() {
    if (isDemoUser) {
      await fetch("/api/auth/demo", { method: "DELETE" });
      router.push("/login");
      router.refresh();
      return;
    }
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const visibleAdminNav = ADMIN_NAV.filter(
    (item) => !item.roles || item.roles.includes(profile.role)
  );

  const isActive = (href: string) => {
    if (href === "/dashboard" || href === "/dashboard/admin") {
      return pathname === href;
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  // Super Admin gets a dedicated pure-white Left Menubar focused on management & credentials
  if (profile.role === "super_admin") {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex">
        <aside className="hidden lg:fixed lg:inset-y-0 lg:flex lg:w-64 lg:flex-col bg-white border-r border-[#E5E7EB]">
          <div className="h-16 px-5 border-b border-[#E5E7EB] flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/kiet-logo.png" alt="KIET" className="h-6 w-auto object-contain" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/lab-logo.jpg" alt="Lab" className="h-7 w-auto object-contain rounded" />
            <span className="h-4 w-px bg-[#E5E7EB]" aria-hidden="true" />
            <span className="text-sm font-bold tracking-tight text-[#111827]">K-TOP</span>
          </div>

          <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
            <div>
              <p className="px-3 mb-2 text-[10px] font-semibold uppercase tracking-widest text-[#64748B]">
                Super Admin
              </p>
              <ul className="space-y-1">
                {visibleAdminNav.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                          active
                            ? "bg-[#2563EB]/10 text-[#2563EB]"
                            : "text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#111827]"
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div>
              <p className="px-3 mb-2 text-[10px] font-semibold uppercase tracking-widest text-[#64748B]">
                System
              </p>
              <ul className="space-y-1">
                {[
                  { label: "System Health", href: "/dashboard/system-health", icon: HeartPulse },
                  { label: "Settings", href: "/dashboard/settings", icon: Settings },
                ].map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                          active
                            ? "bg-[#2563EB]/10 text-[#2563EB]"
                            : "text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#111827]"
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          </nav>

          <div className="border-t border-[#E5E7EB] p-4 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[#111827]">
                {profile.full_name || "Super Admin"}
              </p>
              <p className="truncate text-[11px] text-[#64748B]">{profile.email}</p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="text-xs font-medium text-[#64748B] hover:text-[#DC2626] shrink-0 transition"
            >
              Sign out
            </button>
          </div>
        </aside>

        <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
          <header className="lg:hidden sticky top-0 z-40 bg-white border-b border-[#E5E7EB] h-14 px-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F8FAFC]"
                aria-label="Open navigation"
              >
                <Menu className="h-5 w-5" />
              </button>
              <span className="font-bold text-sm text-[#111827]">K-TOP Admin</span>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="text-xs font-medium text-[#64748B] hover:text-[#DC2626]"
            >
              Sign out
            </button>
          </header>

          {mobileOpen && (
            <div className="fixed inset-0 z-50 lg:hidden flex">
              <div className="fixed inset-0 bg-black/25" onClick={() => setMobileOpen(false)} />
              <div className="relative w-72 max-w-full bg-white h-full border-r border-[#E5E7EB] p-4 flex flex-col">
                <div className="flex items-center justify-between pb-4 border-b border-[#E5E7EB]">
                  <span className="font-bold text-[#111827]">K-TOP Super Admin</span>
                  <button
                    type="button"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F8FAFC]"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <ul className="flex-1 overflow-y-auto py-4 space-y-1">
                  {visibleAdminNav.map((item) => {
                    const Icon = item.icon;
                    const active = isActive(item.href);
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          onClick={() => setMobileOpen(false)}
                          className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium ${
                            active ? "bg-[#2563EB]/10 text-[#2563EB]" : "text-[#64748B]"
                          }`}
                        >
                          <Icon className="h-4 w-4" />
                          {item.label}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          )}

          <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-6">{children}</main>

          <footer className="bg-white border-t border-[#E5E7EB]">
            <div className="w-full px-4 sm:px-6 lg:px-8 py-3 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#64748B]">
              <span>
                &copy; {new Date().getFullYear()} K-TOP · KIET Telemetry &amp; Operations Portal —
                KIET SmartCity Lab.
              </span>
              <Link href="/dashboard/system-health" className="hover:text-[#111827] transition">
                System Status
              </Link>
            </div>
          </footer>
        </div>
      </div>
    );
  }

  // Standard Operator / Viewer / Developer / Admin UI with Top Navigation Bar
  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      <header
        className={`sticky top-0 z-40 transition-all duration-200 ${
          scrolled
            ? "bg-white/95 backdrop-blur-md border-b border-[#E5E7EB] shadow-2xs"
            : "bg-transparent border-b border-transparent"
        }`}
      >
        <div className="w-full px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg p-1.5 text-[#64748B] hover:bg-slate-900/5"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <Link href="/dashboard" className="flex items-center gap-3">
              <div className="flex items-center gap-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/kiet-logo.png"
                  alt="KIET Group of Institutions"
                  className="h-7 w-auto object-contain"
                />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/lab-logo.jpg"
                  alt="KIET Smart City Lab"
                  className="h-8 w-auto object-contain rounded"
                />
              </div>
              <span className="h-5 w-px bg-[#E5E7EB]" aria-hidden="true" />
              <span className="text-base font-bold tracking-tight text-[#111827]">K-TOP</span>
            </Link>
          </div>

          <nav className="hidden lg:flex items-center gap-1.5 flex-1">
            {PRIMARY_NAV.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                    active
                      ? "bg-[#2563EB]/10 text-[#2563EB]"
                      : "bg-transparent text-[#64748B] hover:bg-slate-900/5 hover:text-[#111827]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}

            {visibleAdminNav.length > 0 && (
              <div className="relative flex items-center">
                <button
                  type="button"
                  onClick={() => setAdminMenuOpen((prev) => !prev)}
                  className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                    pathname.startsWith("/dashboard/admin")
                      ? "bg-[#2563EB]/10 text-[#2563EB]"
                      : "bg-transparent text-[#64748B] hover:bg-slate-900/5 hover:text-[#111827]"
                  }`}
                >
                  Admin
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>

                {adminMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-10"
                      onClick={() => setAdminMenuOpen(false)}
                    />
                    <div className="absolute left-0 top-full mt-1 w-52 z-20 rounded-xl border border-[#E5E7EB] bg-white p-1.5 shadow-lg">
                      {visibleAdminNav.map((item) => {
                        const Icon = item.icon;
                        const active = isActive(item.href);
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={() => setAdminMenuOpen(false)}
                            className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition ${
                              active
                                ? "bg-[#2563EB]/10 text-[#2563EB]"
                                : "text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#111827]"
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5" />
                            {item.label}
                          </Link>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            )}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleSignOut}
              className="text-xs font-medium text-[#64748B] hover:text-[#DC2626] transition"
              title="Sign out"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/25" onClick={() => setMobileOpen(false)} />
          <div className="relative w-72 max-w-full bg-white h-full border-r border-[#E5E7EB] p-4 flex flex-col">
            <div className="flex items-center justify-between pb-4 border-b border-[#E5E7EB]">
              <span className="font-bold text-[#111827]">K-TOP</span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F8FAFC]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto py-4 space-y-5">
              <ul className="space-y-1">
                {PRIMARY_NAV.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium ${
                          active ? "bg-[#2563EB]/10 text-[#2563EB]" : "text-[#64748B]"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </div>
      )}

      <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-4">{children}</main>

      <footer className="bg-white border-t border-[#E5E7EB]">
        <div className="w-full px-4 sm:px-6 lg:px-8 py-2.5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#64748B]">
          <span>
            &copy; {new Date().getFullYear()} K-TOP · KIET Telemetry &amp; Operations Portal — KIET
            SmartCity Lab.
          </span>
          <div className="flex items-center gap-4">
            <Link href="/dashboard/system-health" className="hover:text-[#111827] transition">
              System Status
            </Link>
            <Link href="/dashboard/settings" className="hover:text-[#111827] transition">
              Terms &amp; Access Policy
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
