"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Lock, Mail, ShieldCheck, AlertCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const HAS_SUPABASE_CONFIG = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL);

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberSession, setRememberSession] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submitCredentials(targetEmail: string, targetPassword: string) {
    setError(null);
    setLoading(true);
    try {
      if (!HAS_SUPABASE_CONFIG) {
        const res = await fetch("/api/auth/demo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: targetEmail.trim().toLowerCase(),
            password: targetPassword,
          }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          setError(data.error?.message || "Invalid demo credentials.");
          setLoading(false);
          return;
        }
        router.push("/dashboard");
        router.refresh();
        return;
      }

      const supabase = createClient();
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: targetEmail.trim().toLowerCase(),
        password: targetPassword,
      });

      if (authError) {
        setError("Invalid credentials or account is not authorized.");
        setLoading(false);
        return;
      }

      if (!rememberSession && typeof window !== "undefined") {
        sessionStorage.setItem("ctop_ephemeral_session", "1");
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Unable to reach authentication service. Check environment configuration.");
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError("Please enter both your email address and password.");
      return;
    }
    await submitCredentials(email, password);
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex items-center justify-center gap-3.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/kiet-logo.png"
            alt="KIET Group of Institutions"
            className="h-9 w-auto object-contain"
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/lab-logo.jpg"
            alt="KIET Smart City Lab"
            className="h-11 w-auto object-contain rounded-lg"
          />
        </div>
        <div className="mt-4 flex flex-col items-center justify-center gap-0.5 text-center">
          <span className="text-2xl font-bold tracking-tight text-[#111827]">K-TOP</span>
          <span className="text-xs font-medium text-[#64748B]">
            KIET Telemetry &amp; Operations Portal · SmartCity Lab
          </span>
        </div>
        <h1 className="mt-6 text-center text-xl font-semibold text-[#111827]">
          Sign in to your workspace
        </h1>
        <p className="mt-1.5 text-center text-sm text-[#64748B]">
          Access is restricted to authorized personnel provisioned by your Super Admin.
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-6 shadow-sm border border-[#E5E7EB] rounded-2xl sm:px-10">
          {error && (
            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-[#DC2626]/20 bg-[#DC2626]/5 p-3.5 text-sm text-[#DC2626]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-[#111827]">
                Email address
              </label>
              <div className="mt-1.5 relative">
                <Mail className="h-4 w-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="operator@organization.com"
                  className="block w-full rounded-xl border border-[#E5E7EB] bg-white pl-10 pr-3.5 py-2.5 text-sm text-[#111827] placeholder-[#94A3B8] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15 transition"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-[#111827]">
                Password
              </label>
              <div className="mt-1.5 relative">
                <Lock className="h-4 w-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="block w-full rounded-xl border border-[#E5E7EB] bg-white pl-10 pr-10 py-2.5 text-sm text-[#111827] placeholder-[#94A3B8] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#111827] transition"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-sm text-[#64748B] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberSession}
                  onChange={(e) => setRememberSession(e.target.checked)}
                  className="h-4 w-4 rounded border-[#E5E7EB] text-[#2563EB] focus:ring-[#2563EB]"
                />
                Remember session
              </label>

              <Link
                href="/forgot-password"
                className="text-sm font-medium text-[#2563EB] hover:text-[#1D4ED8] transition"
              >
                Forgot password?
              </Link>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex justify-center items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 disabled:opacity-60 disabled:cursor-not-allowed transition"
            >
              {loading ? "Signing in..." : "Sign in"}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-[#E5E7EB] flex items-center justify-center gap-2 text-xs text-[#64748B]">
            <ShieldCheck className="h-4 w-4 text-[#16A34A]" />
            <span>Protected by Supabase Auth &amp; Role-Based Access Control</span>
          </div>

          {!HAS_SUPABASE_CONFIG && (
            <div className="mt-5 rounded-xl border border-[#2563EB]/25 bg-[#2563EB]/5 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#2563EB]">
                  Development Demo Logins
                </span>
                <span className="text-[10px] font-medium text-[#64748B]">
                  Supabase not configured
                </span>
              </div>

              <div className="rounded-lg bg-white border border-[#E5E7EB] p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#111827]">
                    1. Super Admin (Platform &amp; Credentials)
                  </span>
                  <span className="rounded-full bg-[#2563EB]/10 px-2 py-0.5 text-[10px] font-medium text-[#2563EB]">
                    super_admin
                  </span>
                </div>
                <p className="font-mono text-[11px] text-[#64748B]">
                  demo-admin@ctop.local · CTOP-Demo-2026!
                </p>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setEmail("demo-admin@ctop.local");
                    setPassword("CTOP-Demo-2026!");
                    submitCredentials("demo-admin@ctop.local", "CTOP-Demo-2026!");
                  }}
                  className="w-full rounded-lg border border-[#2563EB] bg-white py-1.5 text-xs font-semibold text-[#2563EB] hover:bg-[#2563EB] hover:text-white transition"
                >
                  Sign In as Super Admin
                </button>
              </div>

              <div className="rounded-lg bg-white border border-[#E5E7EB] p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#111827]">
                    2. Operator / Viewer (Data &amp; Logs Only)
                  </span>
                  <span className="rounded-full bg-[#16A34A]/10 px-2 py-0.5 text-[10px] font-medium text-[#16A34A]">
                    viewer
                  </span>
                </div>
                <p className="font-mono text-[11px] text-[#64748B]">
                  demo-viewer@ctop.local · CTOP-Viewer-2026!
                </p>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setEmail("demo-viewer@ctop.local");
                    setPassword("CTOP-Viewer-2026!");
                    submitCredentials("demo-viewer@ctop.local", "CTOP-Viewer-2026!");
                  }}
                  className="w-full rounded-lg border border-[#16A34A] bg-white py-1.5 text-xs font-semibold text-[#16A34A] hover:bg-[#16A34A] hover:text-white transition"
                >
                  Sign In as Data Viewer
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
