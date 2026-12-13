import {
  Cloud,
  CloudRain,
  Cpu,
  Droplets,
  Leaf,
  Radio,
  Sprout,
  Sun,
  Thermometer,
  Trash2,
  Wind,
  Zap,
} from "lucide-react";

const ICON_MAP = {
  droplets: Droplets,
  water: Droplets,
  "cloud-rain": CloudRain,
  rainwater: CloudRain,
  wind: Wind,
  air: Wind,
  sun: Sun,
  solar: Sun,
  sprout: Sprout,
  agriculture: Sprout,
  leaf: Leaf,
  thermometer: Thermometer,
  environment: Thermometer,
  "trash-2": Trash2,
  waste: Trash2,
  cloud: Cloud,
  zap: Zap,
  electric: Zap,
  radio: Radio,
  cpu: Cpu,
} as const;

export function CategoryIcon({
  icon,
  className = "h-5 w-5",
}: {
  icon?: string | null;
  className?: string;
}) {
  const key = (icon || "cpu").toLowerCase() as keyof typeof ICON_MAP;
  const IconComponent = ICON_MAP[key] || Cpu;
  return <IconComponent className={className} />;
}
