export type UserRole = "super_admin" | "admin" | "developer" | "viewer";
export type UserStatus = "active" | "suspended" | "pending";
export type NodeStatus = "online" | "offline" | "delayed" | "api_error" | "disabled";
export type DataSourceType = "thingspeak" | "http_rest" | "mqtt";
export type CredentialType =
  | "thingspeak_read_key"
  | "thingspeak_write_key"
  | "http_bearer_token"
  | "http_api_key"
  | "mqtt_password"
  | "internal_api_secret"
  | "wifi_password";

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  status: UserStatus;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  microcontroller?: string;
  dashboard_url?: string | null;
  repo_url?: string | null;
  sensors?: string[];
  code_files?: Array<{
    path: string;
    name: string;
    size: number;
    storagePath: string;
    uploadedAt: string;
  }>;
  default_sensors?: string[];
  status: "active" | "inactive";
  created_by: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface NodeRecord {
  id: string;
  node_code: string;
  name: string;
  category_id: string;
  location: string;
  description: string;
  hardware_type: string;
  wifi_ssid?: string | null;
  data_source: DataSourceType;
  expected_interval_seconds: number;
  warning_threshold_multiplier: number;
  offline_threshold_multiplier: number;
  dashboard_url: string | null;
  status: NodeStatus;
  is_enabled: boolean;
  last_reading_at: string | null;
  last_sync_at: string | null;
  last_sync_error: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  category?: Category;
}

export interface NodeParameter {
  id: string;
  node_id: string;
  field_key: string;
  parameter_key: string;
  display_name: string;
  unit: string;
  data_type: "number" | "boolean" | "string";
  min_value: number | null;
  max_value: number | null;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface NodeDataSource {
  id: string;
  node_id: string;
  source_type: DataSourceType;
  thingspeak_channel_id: string | null;
  endpoint_url: string | null;
  http_method: string | null;
  mqtt_broker_url: string | null;
  mqtt_topic: string | null;
  mqtt_client_id: string | null;
  poll_interval_seconds: number;
  last_entry_id: number | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface NodeReading {
  id: string;
  node_id: string;
  recorded_at: string;
  ingested_at: string;
  source_entry_id: number | null;
  values: Record<string, number | string | boolean | null>;
  raw_payload?: Record<string, unknown> | null;
}

export interface NodeFirmware {
  id: string;
  node_id: string;
  hardware_model: string;
  mcu_architecture: string;
  sensors: string[];
  firmware_version: string;
  repo_url: string | null;
  code_file_path: string | null;
  sample_payload: Record<string, unknown>;
  notes: string;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserCategoryPermission {
  id: string;
  user_id: string;
  category_id: string;
  can_manage: boolean;
  granted_by: string | null;
  created_at: string;
}

export interface UserNodePermission {
  id: string;
  user_id: string;
  node_id: string;
  can_view: boolean;
  can_configure: boolean;
  can_view_docs: boolean;
  can_reveal_read_key: boolean;
  can_reveal_write_key: boolean;
  granted_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  actor_email: string | null;
  actor_role: string | null;
  action: string;
  target_type: string;
  target_id: string | null;
  details: Record<string, unknown>;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
}

export interface WorkerHeartbeat {
  worker_id: string;
  status: "healthy" | "degraded" | "stopped";
  last_heartbeat_at: string;
  last_sync_at: string | null;
  nodes_polled: number;
  failures_count: number;
  last_error: string | null;
  metadata: Record<string, unknown>;
}
