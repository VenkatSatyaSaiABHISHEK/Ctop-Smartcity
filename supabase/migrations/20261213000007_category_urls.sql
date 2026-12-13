-- Add optional dashboard_url and repo_url to categories so nodes inherit them from their category
ALTER TABLE public.categories
  ADD COLUMN IF NOT EXISTS dashboard_url TEXT,
  ADD COLUMN IF NOT EXISTS repo_url TEXT;
