-- ==============================================================================
-- C-TOP (Centralized IoT Management & Monitoring Platform)
-- Initial Database Schema, Indexes, Triggers & Row Level Security (RLS)
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ------------------------------------------------------------------------------
-- 1. PROFILES (extends auth.users)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'viewer' CHECK (role IN ('super_admin', 'admin', 'developer', 'viewer')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'pending')),
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------------------------
-- 2. CATEGORIES
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  icon TEXT NOT NULL DEFAULT 'cpu',
  color TEXT NOT NULL DEFAULT '#2563EB',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

-- ------------------------------------------------------------------------------
-- 3. NODES
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.nodes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  node_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  location TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  hardware_type TEXT NOT NULL DEFAULT 'ESP32',
  data_source TEXT NOT NULL DEFAULT 'thingspeak' CHECK (data_source IN ('thingspeak', 'http_rest', 'mqtt')),
  expected_interval_seconds INTEGER NOT NULL DEFAULT 60 CHECK (expected_interval_seconds >= 10),
  warning_threshold_multiplier NUMERIC(4,2) NOT NULL DEFAULT 2.0,
  offline_threshold_multiplier NUMERIC(4,2) NOT NULL DEFAULT 5.0,
  dashboard_url TEXT,
  status TEXT NOT NULL DEFAULT 'offline' CHECK (status IN ('online', 'offline', 'delayed', 'api_error', 'disabled')),
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  last_reading_at TIMESTAMPTZ,
  last_sync_at TIMESTAMPTZ,
  last_sync_error TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

-- ------------------------------------------------------------------------------
-- 4. NODE PARAMETERS (Dynamic field mapping per node)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.node_parameters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  node_id UUID NOT NULL REFERENCES public.nodes(id) ON DELETE CASCADE,
  field_key TEXT NOT NULL,
  parameter_key TEXT NOT NULL,
  display_name TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT '',
  data_type TEXT NOT NULL DEFAULT 'number' CHECK (data_type IN ('number', 'boolean', 'string')),
  min_value NUMERIC,
  max_value NUMERIC,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(node_id, field_key),
  UNIQUE(node_id, parameter_key)
);

-- ------------------------------------------------------------------------------
-- 5. NODE DATA SOURCES
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.node_data_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  node_id UUID NOT NULL UNIQUE REFERENCES public.nodes(id) ON DELETE CASCADE,
  source_type TEXT NOT NULL CHECK (source_type IN ('thingspeak', 'http_rest', 'mqtt')),
  thingspeak_channel_id TEXT,
  endpoint_url TEXT,
  http_method TEXT DEFAULT 'GET',
  mqtt_broker_url TEXT,
  mqtt_topic TEXT,
  mqtt_client_id TEXT,
  poll_interval_seconds INTEGER NOT NULL DEFAULT 60 CHECK (poll_interval_seconds >= 15),
  last_entry_id BIGINT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------------------------
-- 6. ENCRYPTED API CREDENTIALS (AES-256-GCM; server-side only)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.encrypted_api_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  node_id UUID NOT NULL REFERENCES public.nodes(id) ON DELETE CASCADE,
  credential_type TEXT NOT NULL CHECK (
    credential_type IN (
      'thingspeak_read_key',
      'thingspeak_write_key',
      'http_bearer_token',
      'http_api_key',
      'mqtt_password',
      'internal_api_secret'
    )
  ),
  ciphertext TEXT NOT NULL,
  iv TEXT NOT NULL,
  auth_tag TEXT NOT NULL,
  key_version INTEGER NOT NULL DEFAULT 1,
  masked_hint TEXT NOT NULL DEFAULT '••••••••',
  rotated_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(node_id, credential_type)
);

-- ------------------------------------------------------------------------------
-- 7. NODE READINGS (Time-series sensor readings)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.node_readings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  node_id UUID NOT NULL REFERENCES public.nodes(id) ON DELETE CASCADE,
  recorded_at TIMESTAMPTZ NOT NULL,
  ingested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  source_entry_id BIGINT,
  values JSONB NOT NULL DEFAULT '{}'::jsonb,
  raw_payload JSONB,
  UNIQUE(node_id, recorded_at)
);

-- ------------------------------------------------------------------------------
-- 8. NODE STATUS HISTORY
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.node_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  node_id UUID NOT NULL REFERENCES public.nodes(id) ON DELETE CASCADE,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------------------------
-- 9. USER CATEGORY PERMISSIONS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_category_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  can_manage BOOLEAN NOT NULL DEFAULT false,
  granted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, category_id)
);

-- ------------------------------------------------------------------------------
-- 10. USER NODE PERMISSIONS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_node_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  node_id UUID NOT NULL REFERENCES public.nodes(id) ON DELETE CASCADE,
  can_view BOOLEAN NOT NULL DEFAULT true,
  can_configure BOOLEAN NOT NULL DEFAULT false,
  can_view_docs BOOLEAN NOT NULL DEFAULT true,
  can_reveal_read_key BOOLEAN NOT NULL DEFAULT false,
  can_reveal_write_key BOOLEAN NOT NULL DEFAULT false,
  granted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, node_id)
);

-- ------------------------------------------------------------------------------
-- 11. NODE FIRMWARE & DOCUMENTATION
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.node_firmware (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  node_id UUID NOT NULL UNIQUE REFERENCES public.nodes(id) ON DELETE CASCADE,
  hardware_model TEXT NOT NULL DEFAULT 'ESP32-WROOM-32',
  mcu_architecture TEXT NOT NULL DEFAULT 'Xtensa LX6',
  sensors JSONB NOT NULL DEFAULT '[]'::jsonb,
  firmware_version TEXT NOT NULL DEFAULT '1.0.0',
  repo_url TEXT,
  code_file_path TEXT,
  sample_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  notes TEXT NOT NULL DEFAULT '',
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------------------------
-- 12. AUDIT LOGS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_email TEXT,
  actor_role TEXT,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------------------------
-- 13. SYSTEM SETTINGS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.system_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  description TEXT NOT NULL DEFAULT '',
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------------------------
-- 14. WORKER HEARTBEATS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.worker_heartbeats (
  worker_id TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'healthy' CHECK (status IN ('healthy', 'degraded', 'stopped')),
  last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_sync_at TIMESTAMPTZ,
  nodes_polled INTEGER NOT NULL DEFAULT 0,
  failures_count INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

-- ------------------------------------------------------------------------------
-- 15. CREDENTIAL ACCESS REQUESTS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.credential_access_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  node_id UUID NOT NULL REFERENCES public.nodes(id) ON DELETE CASCADE,
  credential_type TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'revoked')),
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ==============================================================================
-- INDEXES
-- ==============================================================================
CREATE INDEX IF NOT EXISTS idx_categories_slug ON public.categories(slug) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_nodes_category_id ON public.nodes(category_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_nodes_node_code ON public.nodes(node_code) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_nodes_status ON public.nodes(status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_node_parameters_node_id ON public.node_parameters(node_id);
CREATE INDEX IF NOT EXISTS idx_node_readings_node_recorded ON public.node_readings(node_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_node_readings_recorded_at ON public.node_readings(recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_node_status_history_node ON public.node_status_history(node_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_cat_perm_user ON public.user_category_permissions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_node_perm_user ON public.user_node_permissions(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON public.audit_logs(actor_id, created_at DESC);

-- ==============================================================================
-- UPDATED_AT TRIGGER
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'profiles', 'categories', 'nodes', 'node_parameters',
    'node_data_sources', 'encrypted_api_credentials',
    'user_node_permissions', 'node_firmware', 'system_settings'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS set_updated_at ON public.%I', tbl);
    EXECUTE format(
      'CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at()',
      tbl
    );
  END LOOP;
END;
$$;

-- ==============================================================================
-- AUTHORIZATION HELPER FUNCTIONS (SECURITY DEFINER)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() AND status = 'active';
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'super_admin' AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.has_category_access(cat_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (
    public.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.user_category_permissions
      WHERE user_id = auth.uid() AND category_id = cat_id
    )
    OR EXISTS (
      SELECT 1
      FROM public.user_node_permissions unp
      JOIN public.nodes n ON n.id = unp.node_id
      WHERE unp.user_id = auth.uid()
        AND unp.can_view = true
        AND n.category_id = cat_id
        AND n.deleted_at IS NULL
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.has_node_access(n_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (
    public.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.user_node_permissions
      WHERE user_id = auth.uid() AND node_id = n_id AND can_view = true
    )
    OR EXISTS (
      SELECT 1
      FROM public.user_category_permissions ucp
      JOIN public.nodes n ON n.category_id = ucp.category_id
      WHERE ucp.user_id = auth.uid() AND n.id = n_id AND n.deleted_at IS NULL
    )
  );
$$;

-- ==============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ==============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.node_parameters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.node_data_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.encrypted_api_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.node_readings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.node_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_category_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_node_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.node_firmware ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.worker_heartbeats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credential_access_requests ENABLE ROW LEVEL SECURITY;

-- Profiles
CREATE POLICY "Users can view own profile" ON public.profiles
  FOR SELECT USING (id = auth.uid() OR public.is_super_admin());
CREATE POLICY "Super admins manage profiles" ON public.profiles
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- Categories
CREATE POLICY "Users view authorized categories" ON public.categories
  FOR SELECT USING (deleted_at IS NULL AND public.has_category_access(id));
CREATE POLICY "Super admins manage categories" ON public.categories
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- Nodes
CREATE POLICY "Users view authorized nodes" ON public.nodes
  FOR SELECT USING (deleted_at IS NULL AND public.has_node_access(id));
CREATE POLICY "Super admins manage nodes" ON public.nodes
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- Node Parameters
CREATE POLICY "Users view authorized node parameters" ON public.node_parameters
  FOR SELECT USING (public.has_node_access(node_id));
CREATE POLICY "Super admins manage node parameters" ON public.node_parameters
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- Node Data Sources
CREATE POLICY "Users view authorized node data sources" ON public.node_data_sources
  FOR SELECT USING (public.has_node_access(node_id));
CREATE POLICY "Super admins manage node data sources" ON public.node_data_sources
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- Encrypted API Credentials: NO direct client SELECT/INSERT/UPDATE/DELETE.
-- Only service_role (server-side) may access encrypted_api_credentials.

-- Node Readings
CREATE POLICY "Users view authorized node readings" ON public.node_readings
  FOR SELECT USING (public.has_node_access(node_id));

-- Node Status History
CREATE POLICY "Users view authorized node status history" ON public.node_status_history
  FOR SELECT USING (public.has_node_access(node_id));

-- Permissions tables
CREATE POLICY "Users view own category permissions" ON public.user_category_permissions
  FOR SELECT USING (user_id = auth.uid() OR public.is_super_admin());
CREATE POLICY "Super admins manage category permissions" ON public.user_category_permissions
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

CREATE POLICY "Users view own node permissions" ON public.user_node_permissions
  FOR SELECT USING (user_id = auth.uid() OR public.is_super_admin());
CREATE POLICY "Super admins manage node permissions" ON public.user_node_permissions
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- Node Firmware
CREATE POLICY "Users view authorized node firmware" ON public.node_firmware
  FOR SELECT USING (public.has_node_access(node_id));
CREATE POLICY "Super admins manage node firmware" ON public.node_firmware
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- Audit Logs
CREATE POLICY "Super admins view audit logs" ON public.audit_logs
  FOR SELECT USING (public.is_super_admin());

-- System Settings
CREATE POLICY "Authenticated users view system settings" ON public.system_settings
  FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Super admins manage system settings" ON public.system_settings
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- Worker Heartbeats
CREATE POLICY "Authenticated users view worker heartbeats" ON public.worker_heartbeats
  FOR SELECT USING (auth.uid() IS NOT NULL);

-- Credential Access Requests
CREATE POLICY "Users view own credential requests" ON public.credential_access_requests
  FOR SELECT USING (user_id = auth.uid() OR public.is_super_admin());
CREATE POLICY "Users create own credential requests" ON public.credential_access_requests
  FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "Super admins manage credential requests" ON public.credential_access_requests
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- ==============================================================================
-- DEFAULT SYSTEM SETTINGS
-- ==============================================================================
INSERT INTO public.system_settings (key, value, description)
VALUES
  ('default_poll_interval_seconds', '60'::jsonb, 'Default polling interval for new IoT nodes'),
  ('warning_threshold_multiplier', '2.0'::jsonb, 'Multiplier on expected interval before node is marked delayed'),
  ('offline_threshold_multiplier', '5.0'::jsonb, 'Multiplier on expected interval before node is marked offline'),
  ('api_rate_limit_per_minute', '120'::jsonb, 'Default per-user API v1 rate limit per minute')
ON CONFLICT (key) DO NOTHING;
-- Add Wi-Fi network SSID to nodes and allow wifi_password in encrypted_api_credentials
ALTER TABLE public.nodes
  ADD COLUMN IF NOT EXISTS wifi_ssid TEXT NOT NULL DEFAULT '';

ALTER TABLE public.encrypted_api_credentials
  DROP CONSTRAINT IF EXISTS encrypted_api_credentials_credential_type_check;

ALTER TABLE public.encrypted_api_credentials
  ADD CONSTRAINT encrypted_api_credentials_credential_type_check
  CHECK (
    credential_type IN (
      'thingspeak_read_key',
      'thingspeak_write_key',
      'http_bearer_token',
      'http_api_key',
      'mqtt_password',
      'internal_api_secret',
      'wifi_password'
    )
  );
-- Add firmware archive columns to node_firmware and create private storage bucket
ALTER TABLE public.node_firmware
  ADD COLUMN IF NOT EXISTS firmware_archive_path TEXT,
  ADD COLUMN IF NOT EXISTS firmware_archive_name TEXT;

INSERT INTO storage.buckets (id, name, public)
VALUES ('node-firmware', 'node-firmware', false)
ON CONFLICT (id) DO NOTHING;
-- Ensure Supabase roles (including service_role) have schema & table privileges
GRANT USAGE ON SCHEMA public TO postgres, anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO postgres, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO postgres, service_role, authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO postgres, anon, authenticated, service_role;
-- Add default_sensors list to categories so each Smart City category defines its sensor types
ALTER TABLE public.categories
  ADD COLUMN IF NOT EXISTS default_sensors JSONB NOT NULL DEFAULT '[]'::jsonb;
-- Add microcontroller, sensors list, and code_files tree to categories
ALTER TABLE public.categories
  ADD COLUMN IF NOT EXISTS microcontroller TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS sensors JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS code_files JSONB NOT NULL DEFAULT '[]'::jsonb;
-- Add optional dashboard_url and repo_url to categories so nodes inherit them from their category
ALTER TABLE public.categories
  ADD COLUMN IF NOT EXISTS dashboard_url TEXT,
  ADD COLUMN IF NOT EXISTS repo_url TEXT;
-- ==============================================================================
-- Option B: Hourly Rollups + 90-Day Raw Retention Policy
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.node_readings_hourly (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  node_id UUID NOT NULL REFERENCES public.nodes(id) ON DELETE CASCADE,
  bucket_hour TIMESTAMPTZ NOT NULL,
  sample_count INTEGER NOT NULL DEFAULT 0,
  stats JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(node_id, bucket_hour)
);

CREATE INDEX IF NOT EXISTS idx_node_readings_hourly_lookup
  ON public.node_readings_hourly(node_id, bucket_hour DESC);

ALTER TABLE public.node_readings_hourly ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users view authorized hourly rollups" ON public.node_readings_hourly;
CREATE POLICY "Users view authorized hourly rollups" ON public.node_readings_hourly
  FOR SELECT USING (public.has_node_access(node_id));

GRANT ALL ON TABLE public.node_readings_hourly TO postgres, service_role;
GRANT SELECT ON TABLE public.node_readings_hourly TO authenticated;

-- Aggregates raw readings into hourly buckets (min, max, avg, count per parameter)
-- and safely prunes raw rows older than retention_days (default 90 days).
CREATE OR REPLACE FUNCTION public.rollup_and_prune_readings(retention_days INTEGER DEFAULT 90)
RETURNS TABLE(rolled_up_buckets INTEGER, pruned_rows INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cutoff TIMESTAMPTZ := now() - make_interval(days => GREATEST(retention_days, 7));
  v_buckets INTEGER := 0;
  v_pruned INTEGER := 0;
BEGIN
  WITH raw_expanded AS (
    SELECT
      r.node_id,
      date_trunc('hour', r.recorded_at) AS bucket_hour,
      kv.key AS param_key,
      (kv.value)::numeric AS num_val
    FROM public.node_readings r
    CROSS JOIN LATERAL jsonb_each_text(r.values) AS kv(key, value)
    WHERE r.recorded_at < now()
      AND kv.value ~ '^-?[0-9]+(\.[0-9]+)?$'
  ),
  param_agg AS (
    SELECT
      node_id,
      bucket_hour,
      param_key,
      COUNT(*)::int AS cnt,
      MIN(num_val) AS min_val,
      MAX(num_val) AS max_val,
      ROUND(AVG(num_val)::numeric, 4) AS avg_val
    FROM raw_expanded
    GROUP BY node_id, bucket_hour, param_key
  ),
  bucket_agg AS (
    SELECT
      node_id,
      bucket_hour,
      MAX(cnt)::int AS sample_count,
      jsonb_object_agg(
        param_key,
        jsonb_build_object(
          'min', min_val,
          'max', max_val,
          'avg', avg_val,
          'count', cnt
        )
      ) AS stats
    FROM param_agg
    GROUP BY node_id, bucket_hour
  ),
  upserted AS (
    INSERT INTO public.node_readings_hourly (node_id, bucket_hour, sample_count, stats)
    SELECT node_id, bucket_hour, sample_count, stats FROM bucket_agg
    ON CONFLICT (node_id, bucket_hour) DO UPDATE
      SET sample_count = EXCLUDED.sample_count,
          stats = EXCLUDED.stats,
          updated_at = now()
    RETURNING 1
  )
  SELECT COUNT(*)::int INTO v_buckets FROM upserted;

  WITH deleted AS (
    DELETE FROM public.node_readings
    WHERE recorded_at < v_cutoff
    RETURNING 1
  )
  SELECT COUNT(*)::int INTO v_pruned FROM deleted;

  RETURN QUERY SELECT v_buckets, v_pruned;
END;
$$;

GRANT EXECUTE ON FUNCTION public.rollup_and_prune_readings(INTEGER) TO postgres, service_role;
