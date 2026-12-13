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
