-- Add default_sensors list to categories so each Smart City category defines its sensor types
ALTER TABLE public.categories
  ADD COLUMN IF NOT EXISTS default_sensors JSONB NOT NULL DEFAULT '[]'::jsonb;
