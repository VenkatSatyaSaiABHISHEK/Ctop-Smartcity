-- Add firmware archive columns to node_firmware and create private storage bucket
ALTER TABLE public.node_firmware
  ADD COLUMN IF NOT EXISTS firmware_archive_path TEXT,
  ADD COLUMN IF NOT EXISTS firmware_archive_name TEXT;

INSERT INTO storage.buckets (id, name, public)
VALUES ('node-firmware', 'node-firmware', false)
ON CONFLICT (id) DO NOTHING;
