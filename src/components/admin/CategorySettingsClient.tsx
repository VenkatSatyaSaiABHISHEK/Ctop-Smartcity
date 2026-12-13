"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download, FileCode2, FolderUp, Plus, Upload, X } from "lucide-react";
import type { Category } from "@/types/database";

const MICROCONTROLLERS = [
  "ESP32-WROOM-32",
  "ESP32-S3",
  "ESP32-C3",
  "ESP8266 NodeMCU",
  "Arduino Uno R4 WiFi",
  "Raspberry Pi Pico W",
  "Raspberry Pi 4 / 5",
  "Custom",
];

export function CategorySettingsClient({
  category,
  saveAction,
}: {
  category: Category;
  saveAction: (formData: FormData) => Promise<void>;
}) {
  const router = useRouter();
  const initialMcu = category.microcontroller || "ESP32-WROOM-32";
  const isPresetMcu = MICROCONTROLLERS.includes(initialMcu);

  const [mcu, setMcu] = useState(isPresetMcu ? initialMcu : "Custom");
  const [customMcu, setCustomMcu] = useState(isPresetMcu ? "" : initialMcu);
  const [sensorInput, setSensorInput] = useState("");
  const [sensors, setSensors] = useState<string[]>(
    Array.isArray(category.sensors) ? category.sensors : []
  );

  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);
  const [codeFiles, setCodeFiles] = useState(
    Array.isArray(category.code_files) ? category.code_files : []
  );

  async function handleFilesUpload(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    setUploadMsg(null);

    try {
      const formData = new FormData();
      for (let i = 0; i < fileList.length; i += 1) {
        const f = fileList[i];
        const relPath =
          (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
        formData.append("files", f);
        formData.append("paths", relPath);
      }

      const res = await fetch(`/api/admin/categories/${category.id}/files`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setUploadMsg(data.error?.message || "Upload failed.");
      } else {
        setCodeFiles(data.codeFiles ?? []);
        setUploadMsg(`Uploaded ${data.uploadedCount} file(s) to Supabase Storage.`);
        router.refresh();
      }
    } catch {
      setUploadMsg("Network error while uploading files.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Category Hardware, Sensors & Details Form */}
      <form
        action={saveAction}
        className="rounded-xl border border-[#E5E7EB] bg-white p-6 shadow-xs space-y-5"
      >
        <h2 className="text-base font-semibold text-[#111827]">
          Category Details, Microcontroller &amp; Sensors
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#111827]">Category Name</label>
            <input
              name="name"
              defaultValue={category.name}
              required
              className="mt-1 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#111827]">Description</label>
            <input
              name="description"
              defaultValue={category.description}
              className="mt-1 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#111827]">Icon</label>
            <select
              name="icon"
              defaultValue={category.icon}
              className="mt-1 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm bg-white"
            >
              <option value="wind">Air Quality (Indoor / Outdoor)</option>
              <option value="droplets">Water Monitoring</option>
              <option value="cloud-rain">Rainwater Harvesting</option>
              <option value="sun">Solar Energy</option>
              <option value="trash-2">Smart Bin / Waste</option>
              <option value="zap">Smart Electric / Grid</option>
              <option value="sprout">Smart Agriculture</option>
              <option value="cloud">Cloud / Server Room</option>
              <option value="cpu">Generic IoT / Custom</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#111827]">Color Pattern</label>
            <input
              name="color"
              type="color"
              defaultValue={category.color}
              className="mt-1 h-9.5 w-full rounded-lg border border-[#E5E7EB] p-1 bg-white"
            />
          </div>
        </div>

        {/* Microcontroller / Motherboard & URLs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-[#E5E7EB]">
          <div>
            <label className="block text-xs font-semibold text-[#111827]">
              Microcontroller / Motherboard
            </label>
            <select
              value={mcu}
              onChange={(e) => setMcu(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm bg-white"
            >
              {MICROCONTROLLERS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            {mcu === "Custom" && (
              <input
                value={customMcu}
                onChange={(e) => setCustomMcu(e.target.value)}
                placeholder="Enter custom microcontroller"
                className="mt-2 w-full rounded-lg border border-[#E5E7EB] px-3 py-1.5 text-xs"
              />
            )}
            <input
              type="hidden"
              name="microcontroller"
              value={mcu === "Custom" ? customMcu.trim() || "Custom MCU" : mcu}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#111827]">
              Category Dashboard URL
            </label>
            <input
              name="dashboard_url"
              type="url"
              defaultValue={category.dashboard_url || ""}
              placeholder="https://..."
              className="mt-1 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#111827]">
              Firmware / GitHub Repo URL
            </label>
            <input
              name="repo_url"
              type="url"
              defaultValue={category.repo_url || ""}
              placeholder="https://github.com/..."
              className="mt-1 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm"
            />
          </div>
        </div>

        {/* Attached Sensors (Add One by One) */}
        <div className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 space-y-3">
          <div>
            <label className="block text-xs font-semibold text-[#111827]">
              Attached Sensors (Add One by One)
            </label>
            <p className="text-[11px] text-[#64748B]">
              Specify each sensor used in this category (e.g., PMS5003, DHT22, MQ-135).
            </p>
          </div>

          <div className="flex gap-2">
            <input
              value={sensorInput}
              onChange={(e) => setSensorInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  const val = sensorInput.trim();
                  if (val && !sensors.includes(val)) {
                    setSensors((prev) => [...prev, val]);
                    setSensorInput("");
                  }
                }
              }}
              placeholder="Enter sensor name..."
              className="flex-1 rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm"
            />
            <button
              type="button"
              onClick={() => {
                const val = sensorInput.trim();
                if (val && !sensors.includes(val)) {
                  setSensors((prev) => [...prev, val]);
                  setSensorInput("");
                }
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Sensor
            </button>
          </div>

          <input type="hidden" name="sensors_json" value={JSON.stringify(sensors)} />

          {sensors.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {sensors.map((s, idx) => (
                <span
                  key={s}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 text-xs font-medium text-[#111827]"
                >
                  <span className="text-[10px] font-bold text-[#2563EB]">{idx + 1}.</span>
                  {s}
                  <button
                    type="button"
                    onClick={() => setSensors((prev) => prev.filter((item) => item !== s))}
                    className="text-[#94A3B8] hover:text-[#DC2626]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <button
          type="submit"
          className="rounded-xl bg-[#2563EB] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1D4ED8] transition"
        >
          Save Category Settings
        </button>
      </form>

      {/* Multi-File / Folder Code Project Structure (Stored in Supabase Storage) */}
      <div className="rounded-xl border border-[#E5E7EB] bg-white p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#111827]">
              Category Code Repository (Multi-File &amp; Folder Upload)
            </h2>
            <p className="text-xs text-[#64748B]">
              Upload multiple project files or an entire folder structure to Supabase Storage for
              developers to browse and download.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition">
              <Upload className="h-3.5 w-3.5" />
              {uploading ? "Uploading..." : "Upload Files"}
              <input
                type="file"
                multiple
                disabled={uploading}
                onChange={(e) => handleFilesUpload(e.target.files)}
                className="hidden"
              />
            </label>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#2563EB] bg-white px-3.5 py-2 text-xs font-semibold text-[#2563EB] hover:bg-[#2563EB] hover:text-white transition">
              <FolderUp className="h-3.5 w-3.5" />
              Upload Folder
              <input
                type="file"
                multiple
                webkitdirectory=""
                disabled={uploading}
                onChange={(e) => handleFilesUpload(e.target.files)}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {uploadMsg && (
          <p className="text-xs font-medium text-[#2563EB]">{uploadMsg}</p>
        )}

        {codeFiles.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-[#F8FAFC] p-6 text-center text-xs text-[#64748B]">
            No project files uploaded yet. Upload files or a folder above.
          </div>
        ) : (
          <div className="rounded-xl border border-[#E5E7EB] overflow-hidden">
            <div className="bg-[#F8FAFC] px-4 py-2 border-b border-[#E5E7EB] text-[11px] font-semibold text-[#64748B]">
              {codeFiles.length} file(s) stored in Supabase
            </div>
            <ul className="divide-y divide-[#E5E7EB]">
              {codeFiles.map((f) => (
                <li
                  key={f.path}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs hover:bg-[#F8FAFC]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FileCode2 className="h-4 w-4 text-[#2563EB] shrink-0" />
                    <span className="font-mono text-[#111827] truncate">{f.path}</span>
                    <span className="text-[11px] text-[#94A3B8] shrink-0">
                      ({Math.max(1, Math.round(f.size / 1024))} KB)
                    </span>
                  </div>
                  <a
                    href={`/api/admin/categories/${category.id}/files?path=${encodeURIComponent(f.path)}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-medium text-[#111827] hover:border-[#2563EB] shrink-0"
                  >
                    <Download className="h-3 w-3" />
                    Download
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
