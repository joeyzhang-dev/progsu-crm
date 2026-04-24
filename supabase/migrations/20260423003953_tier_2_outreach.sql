-- ============================================================================
-- Tier 2 outreach rules (plans/09-feature-roadmap.md)
-- followup_rules table + apply_followup_rules() + followups_due_this_week view
-- ============================================================================

CREATE TABLE public.followup_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tag_name text,
  status text,
  stale_after_days int NOT NULL,
  priority int NOT NULL DEFAULT 5,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_followup_rules_tag ON public.followup_rules(lower(tag_name), status);

ALTER TABLE public.followup_rules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated full access" ON public.followup_rules
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TRIGGER trg_audit_followup_rules
  AFTER INSERT OR UPDATE OR DELETE ON public.followup_rules
  FOR EACH ROW EXECUTE FUNCTION public.fn_audit_row();

INSERT INTO public.followup_rules (tag_name, status, stale_after_days, priority, notes) VALUES
  ('Sponsor',   'active', 30,  1, 'Active sponsor not touched in a month — follow up'),
  ('Outreach',  'lead',    7,  1, 'Fresh outreach target — reach out within the week'),
  ('Sponsor',   'lead',   14,  2, 'Sponsor lead not touched in 2 weeks — follow up'),
  ('Partner',   'active', 45,  3, 'Active partner maintenance cadence'),
  ('Alumni',    'active', 180, 4, 'Alumni re-engagement cadence'),
  ('Mentor',    'active', 90,  4, 'Active mentor maintenance cadence');

CREATE OR REPLACE FUNCTION public.apply_followup_rules()
RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $apply$
DECLARE
  v_updated int := 0;
BEGIN
  WITH matching AS (
    SELECT DISTINCT c.id
    FROM public.contacts c
    JOIN public.contact_tags ct ON ct.contact_id = c.id
    JOIN public.tags t ON t.id = ct.tag_id
    JOIN public.followup_rules r
      ON lower(r.tag_name) = lower(t.name)
     AND r.status = c.status
    LEFT JOIN public.v_contact_signals s ON s.contact_id = c.id
    WHERE c.next_followup_at IS NULL
      AND c.status IS NOT NULL
      AND (
        s.last_interaction_at IS NULL
        OR s.last_interaction_at < now() - make_interval(days => r.stale_after_days)
      )
  )
  UPDATE public.contacts c
     SET next_followup_at = now(),
         next_step = COALESCE(c.next_step, 'Auto-surfaced by followup_rules')
    FROM matching m
   WHERE c.id = m.id;
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated;
END $apply$;

GRANT EXECUTE ON FUNCTION public.apply_followup_rules() TO authenticated;

CREATE OR REPLACE VIEW public.followups_due_this_week AS
SELECT
  c.id AS contact_id,
  c.first_name,
  c.last_name,
  c.email,
  c.organization,
  c.owner,
  c.next_followup_at,
  c.next_step,
  c.status,
  s.last_interaction_at,
  s.relationship_score,
  COALESCE(
    array_agg(DISTINCT t.name) FILTER (WHERE t.name IS NOT NULL),
    ARRAY[]::text[]
  ) AS tags
FROM public.contacts c
LEFT JOIN public.contact_tags ct ON ct.contact_id = c.id
LEFT JOIN public.tags t ON t.id = ct.tag_id
LEFT JOIN public.v_contact_signals s ON s.contact_id = c.id
WHERE c.next_followup_at <= now() + interval '7 days'
  AND c.status NOT IN ('inactive', 'churned')
GROUP BY c.id, s.last_interaction_at, s.relationship_score
ORDER BY c.next_followup_at ASC NULLS LAST;

GRANT SELECT ON public.followups_due_this_week TO authenticated;
