import type {
  AuditLog,
  Category,
  NodeDataSource,
  NodeFirmware,
  NodeParameter,
  NodeReading,
  NodeRecord,
  Profile,
  WorkerHeartbeat,
} from "@/types/database";

export function isDemoMode(): boolean {
  return (
    process.env.NODE_ENV === "development" &&
    !process.env.NEXT_PUBLIC_SUPABASE_URL &&
    !process.env.SUPABASE_URL
  );
}

export const DEMO_EMAIL = "demo-admin@ctop.local";
export const DEMO_PASSWORD = "CTOP-Demo-2026!";
export const DEMO_VIEWER_EMAIL = "demo-viewer@ctop.local";
export const DEMO_VIEWER_PASSWORD = "CTOP-Viewer-2026!";

export const DEMO_PROFILE: Profile = {
  id: "00000000-0000-0000-0000-000000000001",
  email: DEMO_EMAIL,
  full_name: "Demo Super Admin",
  role: "super_admin",
  status: "active",
  last_login_at: "2026-12-13T11:00:00Z",
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-13T11:00:00Z",
};

export const DEMO_VIEWER_PROFILE: Profile = {
  id: "00000000-0000-0000-0000-000000000002",
  email: DEMO_VIEWER_EMAIL,
  full_name: "Demo Water & IoT Operator",
  role: "viewer",
  status: "active",
  last_login_at: "2026-12-13T11:10:00Z",
  created_at: "2026-12-05T00:00:00Z",
  updated_at: "2026-12-13T11:10:00Z",
};

export const DEMO_USERS: Profile[] = [
  DEMO_PROFILE,
  DEMO_VIEWER_PROFILE,
  {
    id: "00000000-0000-0000-0000-000000000003",
    email: "dev-iot@ctop.local",
    full_name: "Embedded Firmware Developer",
    role: "developer",
    status: "active",
    last_login_at: "2026-12-13T09:45:00Z",
    created_at: "2026-12-03T00:00:00Z",
    updated_at: "2026-12-13T09:45:00Z",
  },
];

export const DEMO_CATEGORIES: Category[] = [
  {
    id: "cat-water-001",
    slug: "water-monitoring",
    name: "Water Monitoring",
    description: "Reservoir water levels, flow rates, pH, and thermal telemetry.",
    icon: "droplets",
    color: "#2563EB",
    status: "active",
    created_by: DEMO_PROFILE.id,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-13T00:00:00Z",
    deleted_at: null,
  },
  {
    id: "cat-air-002",
    slug: "air-quality",
    name: "Air Quality Monitoring",
    description: "PM2.5, PM10, CO2, ambient temperature, and humidity nodes.",
    icon: "wind",
    color: "#0891B2",
    status: "active",
    created_by: DEMO_PROFILE.id,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-13T00:00:00Z",
    deleted_at: null,
  },
  {
    id: "cat-solar-003",
    slug: "solar-monitoring",
    name: "Solar Monitoring",
    description: "PV array voltage, inverter current, power output, and daily yield.",
    icon: "sun",
    color: "#D97706",
    status: "active",
    created_by: DEMO_PROFILE.id,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-13T00:00:00Z",
    deleted_at: null,
  },
  {
    id: "cat-agri-004",
    slug: "smart-agriculture",
    name: "Smart Agriculture",
    description: "Soil moisture, EC, root-zone temperature, and irrigation status.",
    icon: "sprout",
    color: "#16A34A",
    status: "active",
    created_by: DEMO_PROFILE.id,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-13T00:00:00Z",
    deleted_at: null,
  },
];

export const DEMO_NODES: NodeRecord[] = [
  {
    id: "node-water-001",
    node_code: "WATER_001",
    name: "Main Reservoir Tank A",
    category_id: "cat-water-001",
    location: "North Plant — Roof Tank",
    description: "Ultrasonic level + DS18B20 temperature + DHT22 enclosure humidity.",
    hardware_type: "ESP32-WROOM-32",
    wifi_ssid: "KIET-NorthPlant-WiFi",
    data_source: "thingspeak",
    expected_interval_seconds: 60,
    warning_threshold_multiplier: 2,
    offline_threshold_multiplier: 5,
    dashboard_url: "https://thingspeak.com",
    status: "online",
    is_enabled: true,
    last_reading_at: "2026-12-13T11:15:00Z",
    last_sync_at: "2026-12-13T11:15:05Z",
    last_sync_error: null,
    created_by: DEMO_PROFILE.id,
    created_at: "2026-12-02T00:00:00Z",
    updated_at: "2026-12-13T11:15:05Z",
    deleted_at: null,
    category: DEMO_CATEGORIES[0],
  },
  {
    id: "node-air-001",
    node_code: "AIR_001",
    name: "Campus Gate Air Station",
    category_id: "cat-air-002",
    location: "Main Entrance — Mast 2",
    description: "PMS5003 particulate matter + BME280 environmental sensor.",
    hardware_type: "ESP32-S3",
    wifi_ssid: "KIET-MainGate-AP2",
    data_source: "thingspeak",
    expected_interval_seconds: 60,
    warning_threshold_multiplier: 2,
    offline_threshold_multiplier: 5,
    dashboard_url: null,
    status: "online",
    is_enabled: true,
    last_reading_at: "2026-12-13T11:14:30Z",
    last_sync_at: "2026-12-13T11:15:00Z",
    last_sync_error: null,
    created_by: DEMO_PROFILE.id,
    created_at: "2026-12-03T00:00:00Z",
    updated_at: "2026-12-13T11:15:00Z",
    deleted_at: null,
    category: DEMO_CATEGORIES[1],
  },
  {
    id: "node-solar-001",
    node_code: "SOLAR_001",
    name: "Rooftop Array Inverter 1",
    category_id: "cat-solar-003",
    location: "Building B — Solar Deck",
    description: "INA226 DC bus voltage, current, and instantaneous power telemetry.",
    hardware_type: "ESP32-WROOM-32",
    wifi_ssid: "KIET-SolarDeck-WiFi",
    data_source: "thingspeak",
    expected_interval_seconds: 60,
    warning_threshold_multiplier: 2,
    offline_threshold_multiplier: 5,
    dashboard_url: null,
    status: "delayed",
    is_enabled: true,
    last_reading_at: "2026-12-13T11:11:00Z",
    last_sync_at: "2026-12-13T11:15:00Z",
    last_sync_error: null,
    created_by: DEMO_PROFILE.id,
    created_at: "2026-12-04T00:00:00Z",
    updated_at: "2026-12-13T11:15:00Z",
    deleted_at: null,
    category: DEMO_CATEGORIES[2],
  },
  {
    id: "node-agri-001",
    node_code: "AGRI_001",
    name: "Greenhouse Zone 3",
    category_id: "cat-agri-004",
    location: "Greenhouse Sector C",
    description: "Capacitive soil moisture and ambient greenhouse telemetry.",
    hardware_type: "ESP32-C3",
    wifi_ssid: "KIET-Greenhouse-AP",
    data_source: "thingspeak",
    expected_interval_seconds: 120,
    warning_threshold_multiplier: 2,
    offline_threshold_multiplier: 5,
    dashboard_url: null,
    status: "offline",
    is_enabled: true,
    last_reading_at: "2026-12-12T09:40:00Z",
    last_sync_at: "2026-12-13T11:15:00Z",
    last_sync_error: null,
    created_by: DEMO_PROFILE.id,
    created_at: "2026-12-05T00:00:00Z",
    updated_at: "2026-12-13T11:15:00Z",
    deleted_at: null,
    category: DEMO_CATEGORIES[3],
  },
];

export const DEMO_PARAMETERS: NodeParameter[] = [
  {
    id: "p-w-1",
    node_id: "node-water-001",
    field_key: "field1",
    parameter_key: "water_level",
    display_name: "Water Level",
    unit: "%",
    data_type: "number",
    min_value: 0,
    max_value: 100,
    display_order: 0,
    is_active: true,
    created_at: "2026-12-02T00:00:00Z",
    updated_at: "2026-12-02T00:00:00Z",
  },
  {
    id: "p-w-2",
    node_id: "node-water-001",
    field_key: "field2",
    parameter_key: "temperature",
    display_name: "Temperature",
    unit: "°C",
    data_type: "number",
    min_value: -10,
    max_value: 80,
    display_order: 1,
    is_active: true,
    created_at: "2026-12-02T00:00:00Z",
    updated_at: "2026-12-02T00:00:00Z",
  },
  {
    id: "p-w-3",
    node_id: "node-water-001",
    field_key: "field3",
    parameter_key: "humidity",
    display_name: "Humidity",
    unit: "%",
    data_type: "number",
    min_value: 0,
    max_value: 100,
    display_order: 2,
    is_active: true,
    created_at: "2026-12-02T00:00:00Z",
    updated_at: "2026-12-02T00:00:00Z",
  },
  {
    id: "p-a-1",
    node_id: "node-air-001",
    field_key: "field1",
    parameter_key: "pm25",
    display_name: "PM2.5",
    unit: "µg/m³",
    data_type: "number",
    min_value: 0,
    max_value: 500,
    display_order: 0,
    is_active: true,
    created_at: "2026-12-03T00:00:00Z",
    updated_at: "2026-12-03T00:00:00Z",
  },
  {
    id: "p-a-2",
    node_id: "node-air-001",
    field_key: "field2",
    parameter_key: "pm10",
    display_name: "PM10",
    unit: "µg/m³",
    data_type: "number",
    min_value: 0,
    max_value: 500,
    display_order: 1,
    is_active: true,
    created_at: "2026-12-03T00:00:00Z",
    updated_at: "2026-12-03T00:00:00Z",
  },
  {
    id: "p-s-1",
    node_id: "node-solar-001",
    field_key: "field1",
    parameter_key: "voltage",
    display_name: "Bus Voltage",
    unit: "V",
    data_type: "number",
    min_value: 0,
    max_value: 100,
    display_order: 0,
    is_active: true,
    created_at: "2026-12-04T00:00:00Z",
    updated_at: "2026-12-04T00:00:00Z",
  },
  {
    id: "p-s-2",
    node_id: "node-solar-001",
    field_key: "field2",
    parameter_key: "power",
    display_name: "Power Output",
    unit: "W",
    data_type: "number",
    min_value: 0,
    max_value: 5000,
    display_order: 1,
    is_active: true,
    created_at: "2026-12-04T00:00:00Z",
    updated_at: "2026-12-04T00:00:00Z",
  },
];

export function getDemoReadingsForNode(nodeId: string): NodeReading[] {
  const baseMs = new Date("2026-12-13T11:15:00Z").getTime();
  const points: NodeReading[] = [];
  for (let i = 0; i < 16; i += 1) {
    const ts = new Date(baseMs - i * 10 * 60_000).toISOString();
    let values: Record<string, number> = {};
    if (nodeId === "node-water-001") {
      values = {
        water_level: Number((74 + Math.sin(i * 0.5) * 3.5).toFixed(1)),
        temperature: Number((28.2 + Math.cos(i * 0.4) * 0.8).toFixed(1)),
        humidity: Math.round(64 + Math.sin(i * 0.3) * 4),
      };
    } else if (nodeId === "node-air-001") {
      values = {
        pm25: Number((18.5 + Math.sin(i * 0.6) * 4).toFixed(1)),
        pm10: Number((31.0 + Math.cos(i * 0.5) * 5).toFixed(1)),
      };
    } else if (nodeId === "node-solar-001") {
      values = {
        voltage: Number((48.2 + Math.sin(i * 0.4) * 1.1).toFixed(1)),
        power: Math.round(1420 - i * 18),
      };
    } else {
      values = { soil_moisture: Math.round(52 + Math.sin(i) * 3) };
    }
    points.push({
      id: `demo-r-${nodeId}-${i}`,
      node_id: nodeId,
      recorded_at: ts,
      ingested_at: ts,
      source_entry_id: 1000 - i,
      values,
    });
  }
  return points;
}

export const DEMO_DATA_SOURCES: Record<string, NodeDataSource> = {
  "node-water-001": {
    id: "ds-w-1",
    node_id: "node-water-001",
    source_type: "thingspeak",
    thingspeak_channel_id: "2401982",
    endpoint_url: null,
    http_method: "GET",
    mqtt_broker_url: null,
    mqtt_topic: null,
    mqtt_client_id: null,
    poll_interval_seconds: 60,
    last_entry_id: 1000,
    metadata: {},
    created_at: "2026-12-02T00:00:00Z",
    updated_at: "2026-12-13T11:15:00Z",
  },
};

export const DEMO_FIRMWARE: Record<string, NodeFirmware> = {
  "node-water-001": {
    id: "fw-w-1",
    node_id: "node-water-001",
    hardware_model: "ESP32-WROOM-32",
    mcu_architecture: "Xtensa LX6",
    sensors: ["JSN-SR04T Ultrasonic", "DS18B20 Waterproof Temp", "DHT22"],
    firmware_version: "2.4.1",
    repo_url: "https://github.com/example-iot/ctop-water-node",
    code_file_path: "src/main.cpp",
    sample_payload: { water_level: 75.5, temperature: 28.4, humidity: 65 },
    notes: "Reads ultrasonic distance every 60s and posts to ThingSpeak via HTTPS.",
    updated_by: DEMO_PROFILE.id,
    created_at: "2026-12-02T00:00:00Z",
    updated_at: "2026-12-10T00:00:00Z",
  },
};

export const DEMO_AUDIT_LOGS: AuditLog[] = [
  {
    id: "log-1",
    actor_id: DEMO_PROFILE.id,
    actor_email: DEMO_EMAIL,
    actor_role: "super_admin",
    action: "NODE_REGISTERED",
    target_type: "node",
    target_id: "node-water-001",
    details: { node_code: "WATER_001", data_source: "thingspeak" },
    ip_address: "127.0.0.1",
    user_agent: "Demo Mode",
    created_at: "2026-12-13T10:30:00Z",
  },
  {
    id: "log-2",
    actor_id: DEMO_PROFILE.id,
    actor_email: DEMO_EMAIL,
    actor_role: "super_admin",
    action: "CATEGORY_CREATED",
    target_type: "category",
    target_id: "cat-water-001",
    details: { name: "Water Monitoring", slug: "water-monitoring" },
    ip_address: "127.0.0.1",
    user_agent: "Demo Mode",
    created_at: "2026-12-13T09:15:00Z",
  },
];

export const DEMO_WORKER: WorkerHeartbeat = {
  worker_id: "ctop-demo-worker",
  status: "healthy",
  last_heartbeat_at: "2026-12-13T11:15:00Z",
  last_sync_at: "2026-12-13T11:15:00Z",
  nodes_polled: 4,
  failures_count: 0,
  last_error: null,
  metadata: { mode: "development_demo" },
};
