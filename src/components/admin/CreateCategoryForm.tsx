"use client";

import { useState } from "react";
import { CategoryIcon } from "@/components/ui/CategoryIcon";

export const SMART_CITY_PRESETS = [
  {
    id: "indoor-air",
    name: "Indoor Air Quality",
    description: "Monitors indoor classroom, lab, and building air quality.",
    icon: "wind",
    color: "#22C55E",
  },
  {
    id: "outdoor-air",
    name: "Outdoor Air Quality",
    description: "Monitors ambient campus air, particulates, and gases.",
    icon: "wind",
    color: "#15803D",
  },
  {
    id: "water",
    name: "Water Monitoring",
    description: "Monitors tank levels, flow rate, pH, and water quality.",
    icon: "droplets",
    color: "#2563EB",
  },
  {
    id: "rainwater",
    name: "Rainwater Harvesting",
    description: "Tracks catchment tank storage, rainfall, and filtration.",
    icon: "cloud-rain",
    color: "#0284C7",
  },
  {
    id: "solar",
    name: "Solar Monitoring",
    description: "Tracks PV array voltage, current, power, and energy yield.",
    icon: "sun",
    color: "#EAB308",
  },
  {
    id: "waste",
    name: "Smart Waste / Bin Management",
    description: "Monitors smart bin fill levels, weight, and gas odor.",
    icon: "trash-2",
    color: "#65A30D",
  },
  {
    id: "electric",
    name: "Smart Electric / Energy Grid",
    description: "Monitors 3-phase power, load factor, and feeder health.",
    icon: "zap",
    color: "#F59E0B",
  },
  {
    id: "agriculture",
    name: "Smart Agriculture",
    description: "Monitors soil moisture, EC, and greenhouse climate.",
    icon: "sprout",
    color: "#16A34A",
  },
  {
    id: "cloud",
    name: "Cloud / Server Environment",
    description: "Monitors server rack temperature, humidity, and UPS load.",
    icon: "cloud",
    color: "#6366F1",
  },
];

export function CreateCategoryForm({
  action,
}: {
  action: (formData: FormData) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [icon, setIcon] = useState("wind");
  const [color, setColor] = useState("#22C55E");

  function applyPreset(presetId: string) {
    const p = SMART_CITY_PRESETS.find((item) => item.id === presetId);
    if (!p) return;
    setName(p.name);
    setDescription(p.description);
    setIcon(p.icon);
    setColor(p.color);
  }

  return (
    <form
      action={action}
      className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs space-y-4"
    >
      <div>
        <h2 className="text-sm font-semibold text-[#111827]">Create Smart City Category</h2>
        <p className="text-xs text-[#64748B]">
          Pick a preset or enter a custom category name, icon, and color pattern.
        </p>
      </div>

      {/* Quick Smart City Presets */}
      <div className="flex flex-wrap gap-1.5">
        {SMART_CITY_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => applyPreset(p.id)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-medium text-[#111827] hover:border-[#2563EB] transition"
          >
            <span
              className="h-2.5 w-2.5 rounded-full shrink-0"
              style={{ backgroundColor: p.color }}
            />
            {p.name}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="block text-xs font-medium text-[#111827] mb-1">Category Name *</label>
          <input
            name="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Indoor Air Quality"
            required
            className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#111827] mb-1">Description</label>
          <input
            name="description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short description"
            className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#111827] mb-1">Icon</label>
          <select
            name="icon"
            value={icon}
            onChange={(e) => setIcon(e.target.value)}
            className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm bg-white"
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
          <label className="block text-xs font-medium text-[#111827] mb-1">Color Pattern</label>
          <div className="flex items-center gap-2">
            <input
              name="color"
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="h-9.5 w-14 rounded-lg border border-[#E5E7EB] p-1 bg-white cursor-pointer"
            />
            <div
              className="flex-1 h-9.5 rounded-lg border border-[#E5E7EB] flex items-center gap-2 px-3 text-xs font-mono"
              style={{ backgroundColor: `${color}15`, color }}
            >
              <CategoryIcon icon={icon} className="h-4 w-4 shrink-0" />
              <span>{color}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="flex justify-end pt-1">
        <button
          type="submit"
          className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition shrink-0"
        >
          Create Category
        </button>
      </div>
    </form>
  );
}
