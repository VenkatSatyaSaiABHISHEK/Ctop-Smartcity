"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, Wifi } from "lucide-react";

export interface WifiNetworkSummary {
  ssid: string;
  total: number;
  online: number;
  delayed: number;
  noWifi: number;
  state: "connected" | "delay" | "no_wifi";
}

export function WifiStatusCard({
  networks,
  connectedCount,
  delayCount,
  downCount,
}: {
  networks: WifiNetworkSummary[];
  connectedCount: number;
  delayCount: number;
  downCount: number;
}) {
  const [selectedFilter, setSelectedFilter] = useState<
    "all" | "connected" | "delay" | "no_wifi" | null
  >(null);

  const toggleFilter = (filter: "all" | "connected" | "delay" | "no_wifi") => {
    setSelectedFilter((prev) => (prev === filter ? null : filter));
  };

  const visibleNetworks =
    selectedFilter && selectedFilter !== "all"
      ? networks.filter((n) => n.state === selectedFilter)
      : networks;

  return (
    <div className="h-full flex flex-col justify-between rounded-xl border border-[#E5E7EB] bg-gradient-to-br from-white via-white to-[#F8FAFC] p-4 shadow-xs space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Wifi className="h-4 w-4 text-[#2563EB] shrink-0" />
          <h2 className="text-sm font-semibold text-[#111827] truncate">
            Wi-Fi &amp; Network Status
          </h2>
          <span className="relative flex h-2 w-2 shrink-0" title="Live network monitor">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#16A34A] opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-[#16A34A]" />
          </span>
        </div>

        <button
          type="button"
          onClick={() => toggleFilter("all")}
          className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline shrink-0"
        >
          {networks.length} {networks.length === 1 ? "Network" : "Networks"}
          {selectedFilter ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>
      </div>

      {/* 3 Clean Numerical Boxes — Tap any box to inspect */}
      <div className="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={() => toggleFilter("connected")}
          className={`rounded-xl border p-2.5 text-center transition ${
            selectedFilter === "connected"
              ? "border-[#16A34A] ring-2 ring-[#16A34A]/15 bg-[#F0FDF4]"
              : "border-[#16A34A]/20 bg-gradient-to-b from-white to-[#F0FDF4] hover:border-[#16A34A]/50"
          }`}
        >
          <div className="flex items-center justify-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A] animate-pulse" />
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#16A34A]">
              Wi-Fi OK
            </span>
          </div>
          <p className="mt-1 text-xl font-bold tracking-tight text-[#111827] tabular-nums">
            {connectedCount}
          </p>
        </button>

        <button
          type="button"
          onClick={() => toggleFilter("delay")}
          className={`rounded-xl border p-2.5 text-center transition ${
            selectedFilter === "delay"
              ? "border-[#D97706] ring-2 ring-[#D97706]/15 bg-[#FFFBEB]"
              : "border-[#D97706]/20 bg-gradient-to-b from-white to-[#FFFBEB] hover:border-[#D97706]/50"
          }`}
        >
          <div className="flex items-center justify-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#D97706] animate-pulse" />
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#D97706]">
              Net Delay
            </span>
          </div>
          <p className="mt-1 text-xl font-bold tracking-tight text-[#111827] tabular-nums">
            {delayCount}
          </p>
        </button>

        <button
          type="button"
          onClick={() => toggleFilter("no_wifi")}
          className={`rounded-xl border p-2.5 text-center transition ${
            selectedFilter === "no_wifi"
              ? "border-[#DC2626] ring-2 ring-[#DC2626]/15 bg-[#FEF2F2]"
              : "border-[#DC2626]/20 bg-gradient-to-b from-white to-[#FEF2F2] hover:border-[#DC2626]/50"
          }`}
        >
          <div className="flex items-center justify-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#DC2626]" />
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#DC2626]">
              No Wi-Fi (1d)
            </span>
          </div>
          <p className="mt-1 text-xl font-bold tracking-tight text-[#111827] tabular-nums">
            {downCount}
          </p>
        </button>
      </div>

      {/* Expandable Overall Details when tapped */}
      {selectedFilter && (
        <div className="pt-2 border-t border-[#E5E7EB] space-y-2">
          <div className="flex items-center justify-between text-[11px] text-[#64748B]">
            <span>
              {selectedFilter === "all"
                ? "All Area Networks"
                : selectedFilter === "connected"
                  ? "Connected Networks"
                  : selectedFilter === "delay"
                    ? "Delayed Networks"
                    : "Offline / No Wi-Fi (>24h)"}
            </span>
            <button
              type="button"
              onClick={() => setSelectedFilter(null)}
              className="text-[#2563EB] hover:underline"
            >
              Close
            </button>
          </div>
          {visibleNetworks.length === 0 ? (
            <p className="text-xs text-[#64748B]">No networks in this state.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {visibleNetworks.map((net) => (
                <div
                  key={net.ssid}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-mono text-[11px] font-semibold text-[#111827] truncate">
                      {net.ssid}
                    </p>
                    <p className="text-[10px] text-[#64748B]">
                      {net.online}/{net.total} nodes online
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      net.state === "connected"
                        ? "bg-[#16A34A]/10 text-[#16A34A]"
                        : net.state === "delay"
                          ? "bg-[#D97706]/10 text-[#D97706]"
                          : "bg-[#DC2626]/10 text-[#DC2626]"
                    }`}
                  >
                    {net.state === "connected"
                      ? "Connected"
                      : net.state === "delay"
                        ? "Delay"
                        : "No Wi-Fi"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
