-- K-TOP External Read-Only API Keys for external/open-source project websites
-- Allows Super Admins to issue revocable, node-scoped Read API keys without exposing ThingSpeak credentials.

CREATE TABLE IF NOT EXISTS public.node_read_api_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  node_id UUID NOT NULL REFERENCES public.nodes(id) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT 'External Website',
  key_hash TEXT NOT NULL UNIQUE,
  key_prefix TEXT NOT NULL,
  encrypted_key TEXT NOT NULL,
  iv TEXT NOT NULL,
  auth_tag TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_used_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_node_read_api_keys_node_id ON public.node_read_api_keys(node_id);
CREATE INDEX IF NOT EXISTS idx_node_read_api_keys_key_hash ON public.node_read_api_keys(key_hash);

ALTER TABLE public.node_read_api_keys ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Super admins manage read api keys" ON public.node_read_api_keys;
CREATE POLICY "Super admins manage read api keys"
  ON public.node_read_api_keys
  FOR ALL
  USING (public.current_user_role() = 'super_admin')
  WITH CHECK (public.current_user_role() = 'super_admin');

GRANT ALL ON public.node_read_api_keys TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.node_read_api_keys TO authenticated;
