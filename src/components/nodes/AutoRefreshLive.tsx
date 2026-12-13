"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export function AutoRefreshLive({
  intervalSeconds,
  enabled,
}: {
  intervalSeconds: number;
  enabled: boolean;
}) {
  const router = useRouter();
  const [paused, setPaused] = useState(false);
  const effectiveSec = Math.min(Math.max(intervalSeconds || 15, 15), 60);

  useEffect(() => {
    if (!enabled || paused) return;
    const id = setInterval(() => {
      router.refresh();
    }, effectiveSec * 1000);
    return () => clearInterval(id);
  }, [enabled, paused, effectiveSec, router]);

  if (!enabled) return null;

  return (
    <button
      type="button"
      onClick={() => setPaused((p) => !p)}
      className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#64748B] hover:border-[#2563EB] hover:text-[#111827] transition"
      title="Toggle automatic live refresh"
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          paused ? "bg-[#94A3B8]" : "bg-[#16A34A] animate-pulse"
        }`}
      />
      {paused ? "Auto-refresh paused" : `Live (${effectiveSec}s)`}
    </button>
  );
}
