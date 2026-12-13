"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download, FileSpreadsheet, Upload, CheckCircle2, AlertTriangle } from "lucide-react";
import type { Category } from "@/types/database";

interface ImportRowResult {
  row: number;
  nodeCode: string;
  status: "imported" | "updated" | "error";
  thingSpeakConnected: boolean;
  discoveredFieldCount: number;
  existingFieldCount: number;
  schemaChangeNotice?: string;
  message: string;
}

export function BulkNodeImportCard({ categories }: { categories: Category[] }) {
  const router = useRouter();
  const [selectedCategoryId, setSelectedCategoryId] = useState(categories[0]?.id ?? "");
  const [fieldSyncMode, setFieldSyncMode] = useState<"keep_existing" | "sync_all">("keep_existing");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ImportRowResult[] | null>(null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setResults(null);
    setUploading(true);

    try {
      const csvText = await file.text();
      const res = await fetch("/api/admin/nodes/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csvText, fieldSyncMode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error?.message || "Import failed.");
      } else {
        setResults(data.results ?? []);
        router.refresh();
      }
    } catch {
      setError("Failed to read or upload template file.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  return (
    <div className="rounded-xl border border-[#E5E7EB] bg-white p-6 shadow-xs space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#E5E7EB] pb-4">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-lg bg-[#2563EB]/10 text-[#2563EB] flex items-center justify-center">
            <FileSpreadsheet className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[#111827]">
              Bulk Node Upload (Excel / CSV Template)
            </h2>
            <p className="text-xs text-[#64748B]">
              Download a category template, fill node &amp; Wi-Fi credentials, and upload to
              auto-verify ThingSpeak fields.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Step 1: Download Template */}
        <div className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 space-y-3">
          <p className="text-xs font-semibold text-[#111827]">
            Step 1: Download Category Template
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <select
              value={selectedCategoryId}
              onChange={(e) => setSelectedCategoryId(e.target.value)}
              className="flex-1 rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.slug})
                </option>
              ))}
            </select>
            <a
              href={`/api/admin/nodes/template?categoryId=${encodeURIComponent(selectedCategoryId)}`}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Download Template (.csv)
            </a>
          </div>
        </div>

        {/* Step 2: Upload & Field Diff Handling */}
        <div className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 space-y-3">
          <p className="text-xs font-semibold text-[#111827]">
            Step 2: Upload Filled Template &amp; Analyze ThingSpeak
          </p>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <select
              value={fieldSyncMode}
              onChange={(e) =>
                setFieldSyncMode(e.target.value as "keep_existing" | "sync_all")
              }
              className="flex-1 rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs"
            >
              <option value="keep_existing">
                If fields change (e.g. 4 → 5): Keep existing &amp; warn
              </option>
              <option value="sync_all">
                If fields change (e.g. 4 → 5): Sync all newly discovered fields
              </option>
            </select>
            <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#2563EB] bg-white px-3.5 py-2 text-xs font-semibold text-[#2563EB] hover:bg-[#2563EB] hover:text-white transition shrink-0">
              <Upload className="h-3.5 w-3.5" />
              {uploading ? "Analyzing..." : "Upload CSV"}
              <input
                type="file"
                accept=".csv,text/csv"
                disabled={uploading}
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-[#DC2626]/20 bg-[#DC2626]/5 p-3 text-xs text-[#DC2626]">
          {error}
        </div>
      )}

      {results && results.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[#111827]">Import &amp; ThingSpeak Analysis</p>
          <div className="space-y-2">
            {results.map((r) => (
              <div
                key={`${r.row}-${r.nodeCode}`}
                className={`rounded-lg border p-3 text-xs flex flex-col gap-1 ${
                  r.status === "error"
                    ? "border-[#DC2626]/25 bg-[#FEF2F2]"
                    : "border-[#E5E7EB] bg-[#F8FAFC]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-[#111827]">
                    Row {r.row} · {r.nodeCode}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      r.status === "error" ? "text-[#DC2626]" : "text-[#16A34A]"
                    }`}
                  >
                    {r.status === "error" ? (
                      <AlertTriangle className="h-3.5 w-3.5" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    {r.status.toUpperCase()}
                  </span>
                </div>
                <p className="text-[#64748B]">{r.message}</p>
                {r.schemaChangeNotice && (
                  <p className="text-[#D97706] font-medium">{r.schemaChangeNotice}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
