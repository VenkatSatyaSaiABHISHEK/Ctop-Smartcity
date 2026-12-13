"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download, FileArchive, Upload } from "lucide-react";

export function FirmwareUploadBox({
  nodeId,
  canConfigure,
  archiveName,
}: {
  nodeId: string;
  canConfigure: boolean;
  archiveName?: string | null;
}) {
  const router = useRouter();
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setMessage(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(`/api/nodes/${nodeId}/firmware/upload`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage(data.error?.message || "Upload failed.");
      } else {
        setMessage(`Uploaded ${data.fileName}`);
        router.refresh();
      }
    } catch {
      setMessage("Network error while uploading firmware.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  return (
    <div className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <FileArchive className="h-4 w-4 text-[#2563EB] shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#111827]">
              Device Code / Firmware Package (.zip, .ino, .cpp, .py)
            </p>
            <p className="text-[11px] text-[#64748B] truncate">
              {archiveName ? `Current package: ${archiveName}` : "No firmware archive uploaded yet."}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <a
            href={`/api/nodes/${nodeId}/firmware/download`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition"
          >
            <Download className="h-3.5 w-3.5" />
            Download Code
          </a>

          {canConfigure && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] hover:border-[#2563EB] transition">
              <Upload className="h-3.5 w-3.5" />
              {uploading ? "Uploading..." : "Upload Code"}
              <input
                type="file"
                accept=".zip,.ino,.cpp,.c,.h,.py,.json,.txt,.md"
                disabled={uploading}
                onChange={handleUpload}
                className="hidden"
              />
            </label>
          )}
        </div>
      </div>

      {message && <p className="text-xs text-[#2563EB] font-medium">{message}</p>}
    </div>
  );
}
