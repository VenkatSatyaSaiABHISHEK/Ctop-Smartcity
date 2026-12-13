-- Add microcontroller, sensors list, and code_files tree to categories
ALTER TABLE public.categories
  ADD COLUMN IF NOT EXISTS microcontroller TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS sensors JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS code_files JSONB NOT NULL DEFAULT '[]'::jsonb;
