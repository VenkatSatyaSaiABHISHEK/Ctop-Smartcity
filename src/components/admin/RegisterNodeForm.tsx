"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, PlugZap, AlertCircle } from "lucide-react";
import type { Category } from "@/types/database";

interface MappedParam {
  fieldKey: string;
  parameterKey: string;
  displayName: string;
  unit: string;
  latestValue: string | number | null;
}

export function RegisterNodeForm({ categories }: { categories: Category[] }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [nodeCode, setNodeCode] = useState("");
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [location, setLocation] = useState("");
  const [wifiSsid, setWifiSsid] = useState("");
  const [wifiPassword, setWifiPassword] = useState("");
  const [dataSource, setDataSource] = useState<"thingspeak" | "http_rest" | "mqtt">("thingspeak");
  const [channelId, setChannelId] = useState("");
  const [readApiKey, setReadApiKey] = useState("");
  const [writeApiKey, setWriteApiKey] = useState("");
  const [expectedIntervalSeconds, setExpectedIntervalSeconds] = useState(60);
  const [isEnabled, setIsEnabled] = useState(true);

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
    channelName?: string;
  } | null>(null);
  const [parameters, setParameters] = useState<MappedParam[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  async function handleTestConnection() {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/admin/thingspeak/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channelId, readApiKey: readApiKey || null }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTestResult({ ok: false, message: data.error?.message || "Connection failed" });
        return;
      }

      const discovered = (data.discoveredFields || []) as Array<{
        fieldKey: string;
        label: string;
        latestValue: string | number | null;
      }>;

      setParameters(
        discovered.map((f) => ({
          fieldKey: f.fieldKey,
          displayName: f.label,
          parameterKey: f.label
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "_")
            .replace(/^_|_$/g, "") || f.fieldKey,
          unit: "",
          latestValue: f.latestValue,
        }))
      );

      const detectedSec =
        typeof data.detectedIntervalSeconds === "number" && data.detectedIntervalSeconds >= 10
          ? data.detectedIntervalSeconds
          : 60;
      setExpectedIntervalSeconds(detectedSec);

      setTestResult({
        ok: true,
        channelName: data.channel?.name,
        message: `Connected to "${data.channel?.name || channelId}". Discovered ${discovered.length} field(s) · Auto-detected interval: ${detectedSec}s.`,
      });
    } catch {
      setTestResult({ ok: false, message: "Network error while testing ThingSpeak." });
    } finally {
      setTesting(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/admin/nodes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          nodeCode,
          categoryId,
          location,
          wifiSsid,
          wifiPassword,
          dataSource,
          channelId,
          readApiKey,
          writeApiKey,
          expectedIntervalSeconds: Number(expectedIntervalSeconds),
          isEnabled,
          parameters: parameters.map((p) => ({
            fieldKey: p.fieldKey,
            parameterKey: p.parameterKey,
            displayName: p.displayName,
            unit: p.unit,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error?.message || "Failed to register node.");
        setSubmitting(false);
        return;
      }
      router.push(`/dashboard/nodes/${data.node.id}`);
      router.refresh();
    } catch {
      setSubmitError("Network error while registering node.");
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-[#E5E7EB] bg-white p-6 shadow-xs space-y-6"
    >
      <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-4">
        <div>
          <h2 className="text-base font-semibold text-[#111827]">Register New IoT Node</h2>
          <p className="text-xs text-[#64748B]">
            Validate upstream connection, map sensor fields, and encrypt API credentials.
          </p>
        </div>
      </div>

      {submitError && (
        <div className="rounded-lg border border-[#DC2626]/20 bg-[#DC2626]/5 p-3 text-xs text-[#DC2626]">
          {submitError}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-medium text-[#111827]">1. Node Name *</label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Water Tank Sensor 01"
            className="mt-1 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#111827]">2. Unique Node ID *</label>
          <input
            required
            value={nodeCode}
            onChange={(e) => setNodeCode(e.target.value.toUpperCase())}
            placeholder="WATER_001"
            className="mt-1 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm font-mono uppercase"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#111827]">3. Category *</label>
          <select
            required
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm bg-white"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-[#111827]">4. Location</label>
          <input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Building A — Roof Reservoir"
            className="mt-1 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#111827]">5. Data Source</label>
          <select
            value={dataSource}
            onChange={(e) => setDataSource(e.target.value as "thingspeak" | "http_rest" | "mqtt")}
            className="mt-1 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm bg-white"
          >
            <option value="thingspeak">ThingSpeak REST API</option>
            <option value="http_rest">HTTP REST API</option>
            <option value="mqtt">MQTT (Future Integration)</option>
          </select>
        </div>
      </div>

      {/* Area Wi-Fi Network Assignment */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4">
        <div>
          <label className="block text-xs font-medium text-[#111827]">
            Area Wi-Fi Name (SSID)
          </label>
          <input
            value={wifiSsid}
            onChange={(e) => setWifiSsid(e.target.value)}
            placeholder="e.g. KIET-SmartCity-AP1"
            className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#111827]">
            Wi-Fi Password (Encrypted at rest)
          </label>
          <input
            type="password"
            autoComplete="off"
            value={wifiPassword}
            onChange={(e) => setWifiPassword(e.target.value)}
            placeholder="Optional — stored via AES-256-GCM"
            className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm"
          />
        </div>
      </div>

      {/* ThingSpeak & Credentials */}
      {dataSource === "thingspeak" && (
        <div className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#111827]">
              ThingSpeak Integration &amp; Encrypted Credentials
            </h3>
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testing || !channelId.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
            >
              {testing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <PlugZap className="h-3.5 w-3.5" />
              )}
              Test Connection &amp; Discover Fields
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#111827]">8. Channel ID *</label>
              <input
                value={channelId}
                onChange={(e) => setChannelId(e.target.value)}
                placeholder="e.g. 1234567"
                className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#111827]">
                9. ThingSpeak Read API Key
              </label>
              <input
                type="password"
                autoComplete="off"
                value={readApiKey}
                onChange={(e) => setReadApiKey(e.target.value)}
                placeholder="Encrypted at rest"
                className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#111827]">
                10. ThingSpeak Write API Key
              </label>
              <input
                type="password"
                autoComplete="off"
                value={writeApiKey}
                onChange={(e) => setWriteApiKey(e.target.value)}
                placeholder="Encrypted at rest"
                className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>

          {testResult && (
            <div
              className={`flex items-center gap-2 rounded-lg p-3 text-xs ${
                testResult.ok
                  ? "bg-[#16A34A]/10 text-[#16A34A] border border-[#16A34A]/20"
                  : "bg-[#DC2626]/10 text-[#DC2626] border border-[#DC2626]/20"
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{testResult.message}</span>
            </div>
          )}

          {parameters.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#111827]">
                Discovered Field Mapping
              </p>
              <div className="space-y-2">
                {parameters.map((param, idx) => (
                  <div
                    key={param.fieldKey}
                    className="grid grid-cols-1 sm:grid-cols-4 gap-2 rounded-lg border border-[#E5E7EB] bg-white p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between sm:justify-start gap-2">
                      <span className="font-mono font-semibold text-[#2563EB]">
                        {param.fieldKey}
                      </span>
                      <span className="text-[#64748B]">
                        (latest: {param.latestValue ?? "null"})
                      </span>
                    </div>
                    <input
                      value={param.displayName}
                      onChange={(e) => {
                        const copy = [...parameters];
                        copy[idx].displayName = e.target.value;
                        setParameters(copy);
                      }}
                      placeholder="Display Name"
                      className="rounded border border-[#E5E7EB] px-2.5 py-1"
                    />
                    <input
                      value={param.parameterKey}
                      onChange={(e) => {
                        const copy = [...parameters];
                        copy[idx].parameterKey = e.target.value;
                        setParameters(copy);
                      }}
                      placeholder="json_key"
                      className="rounded border border-[#E5E7EB] px-2.5 py-1 font-mono"
                    />
                    <input
                      value={param.unit}
                      onChange={(e) => {
                        const copy = [...parameters];
                        copy[idx].unit = e.target.value;
                        setParameters(copy);
                      }}
                      placeholder="Unit (e.g. %, °C)"
                      className="rounded border border-[#E5E7EB] px-2.5 py-1"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Activation & Submit */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
        <label className="flex items-center gap-2 text-xs font-medium text-[#111827]">
          <input
            type="checkbox"
            checked={isEnabled}
            onChange={(e) => setIsEnabled(e.target.checked)}
            className="h-4 w-4 rounded border-[#E5E7EB]"
          />
          Activate node immediately after registration (interval auto-detected from ThingSpeak:{" "}
          {expectedIntervalSeconds}s)
        </label>

        <button
          type="submit"
          disabled={submitting || !categoryId}
          className="rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60 transition"
        >
          {submitting ? "Registering Node..." : "Save & Activate Node"}
        </button>
      </div>
    </form>
  );
}
