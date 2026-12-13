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
