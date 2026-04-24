-- ============================================================================
-- Tier 3 — pg_cron + quality_snapshot (plans/09-feature-roadmap.md)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA extensions;

CREATE TABLE public.quality_snapshot (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  taken_at timestamptz NOT NULL DEFAULT now(),
  metrics  jsonb NOT NULL,
  findings jsonb NOT NULL
);

CREATE INDEX idx_quality_snapshot_taken_at ON public.quality_snapshot(taken_at DESC);

ALTER TABLE public.quality_snapshot ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated read" ON public.quality_snapshot
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated append" ON public.quality_snapshot
  FOR INSERT TO authenticated WITH CHECK (true);
REVOKE UPDATE, DELETE ON public.quality_snapshot FROM authenticated, anon;

CREATE TRIGGER trg_audit_quality_snapshot
  AFTER INSERT OR UPDATE OR DELETE ON public.quality_snapshot
  FOR EACH ROW EXECUTE FUNCTION public.fn_audit_row();

CREATE OR REPLACE FUNCTION public.populate_quality_snapshot()
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $snap$
DECLARE
  v_metrics jsonb;
  v_findings jsonb;
BEGIN
  SELECT jsonb_build_object(
    'attribution_pct_7d', (
      SELECT COALESCE(round(100.0 * count(*) FILTER (WHERE actor_source != 'unknown')
                            / NULLIF(count(*), 0), 1), 0)
        FROM public.audit_log
       WHERE occurred_at > now() - interval '7 days'
    ),
    'writes_7d', (SELECT count(*) FROM public.audit_log WHERE occurred_at > now() - interval '7 days'),
    'tag_creation_rate_7d', (
      SELECT count(*) FROM public.audit_log
       WHERE table_name = 'tags' AND op = 'INSERT'
         AND occurred_at > now() - interval '7 days'
    ),
    'followup_sla_pct', (
      SELECT COALESCE(round(100.0 *
        count(*) FILTER (WHERE next_followup_at IS NOT NULL AND next_followup_at >= now())
        / NULLIF(count(*) FILTER (WHERE status = 'active'), 0), 1), 0)
        FROM public.contacts
    ),
    'total_contacts', (SELECT count(*) FROM public.contacts),
    'total_interactions', (SELECT count(*) FROM public.interactions),
    'total_organizations', (SELECT count(*) FROM public.organizations),
    'total_partnerships', (SELECT count(*) FROM public.partnerships),
    'active_partnerships', (SELECT count(*) FROM public.partnerships
                             WHERE stage NOT IN ('fulfilled','declined','lapsed'))
  ) INTO v_metrics;

  SELECT COALESCE(jsonb_object_agg(check_id, n), '{}'::jsonb) INTO v_findings
  FROM (
    SELECT check_id, count(*) AS n FROM public.hygiene_findings GROUP BY check_id
  ) f;

  INSERT INTO public.quality_snapshot (metrics, findings)
  VALUES (v_metrics, COALESCE(v_findings, '{}'::jsonb));
END $snap$;

GRANT EXECUTE ON FUNCTION public.populate_quality_snapshot() TO authenticated;

SELECT cron.schedule(
  'quality-snapshot-nightly',
  '0 2 * * *',
  $cron1$SELECT set_config('app.actor', 'cron:quality_snapshot', true);
         SELECT public.populate_quality_snapshot();$cron1$
);

SELECT cron.schedule(
  'apply-followup-rules-nightly',
  '0 3 * * *',
  $cron2$SELECT set_config('app.actor', 'cron:apply_followup_rules', true);
         SELECT public.apply_followup_rules();$cron2$
);
