-- ============================================================================
-- Tier 2 read RPCs (plans/09-feature-roadmap.md)
-- 6 network-intelligence queries exposed as typed Postgres functions.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.alumni_at_company(p_org_id uuid, p_min_class_year int DEFAULT NULL)
RETURNS TABLE (
  contact_id uuid,
  first_name text,
  last_name text,
  role text,
  class_year smallint,
  relationship_score int,
  last_interaction_at timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT c.id, c.first_name, c.last_name, c.role, ap.class_year,
         s.relationship_score, s.last_interaction_at
  FROM public.contacts c
  JOIN public.alumni_profile ap ON ap.contact_id = c.id
  LEFT JOIN public.v_contact_signals s ON s.contact_id = c.id
  WHERE c.organization_id = p_org_id
    AND (p_min_class_year IS NULL OR ap.class_year >= p_min_class_year)
  ORDER BY s.relationship_score DESC NULLS LAST, ap.class_year DESC;
$$;

CREATE OR REPLACE FUNCTION public.engagement_ranking(p_tag_name text DEFAULT NULL, p_limit int DEFAULT 50)
RETURNS TABLE (
  contact_id uuid,
  first_name text,
  last_name text,
  organization text,
  relationship_score int,
  interactions_90d bigint,
  last_interaction_at timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT c.id, c.first_name, c.last_name, c.organization,
         s.relationship_score, s.interactions_90d, s.last_interaction_at
  FROM public.contacts c
  JOIN public.v_contact_signals s ON s.contact_id = c.id
  WHERE p_tag_name IS NULL OR EXISTS (
    SELECT 1 FROM public.contact_tags ct
    JOIN public.tags t ON t.id = ct.tag_id
    WHERE ct.contact_id = c.id AND lower(t.name) = lower(p_tag_name)
  )
  ORDER BY s.relationship_score DESC NULLS LAST
  LIMIT p_limit;
$$;

CREATE OR REPLACE FUNCTION public.sponsor_history(p_org_id uuid)
RETURNS TABLE (
  partnership_id uuid,
  event_id uuid,
  event_name text,
  event_date timestamptz,
  cycle text,
  stage text,
  tier text,
  value numeric
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT p.id, e.id, e.name, e.date,
         p.cycle, p.stage, p.tier, p.value
  FROM public.partnerships p
  LEFT JOIN public.events e ON e.id = p.event_id
  WHERE p.organization_id = p_org_id
  ORDER BY COALESCE(e.date, p.created_at) DESC;
$$;

CREATE OR REPLACE FUNCTION public.lapsed_sponsors(p_current_cycle text, p_prev_cycle text)
RETURNS TABLE (
  organization_id uuid,
  org_name text,
  last_value numeric,
  last_tier text,
  last_touch timestamptz,
  primary_contact_id uuid
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT o.id, o.name, p_prev.value, p_prev.tier,
         MAX(i.occurred_at), p_prev.primary_contact_id
  FROM public.partnerships p_prev
  JOIN public.organizations o ON o.id = p_prev.organization_id
  LEFT JOIN public.partnerships p_cur
    ON p_cur.organization_id = o.id AND p_cur.cycle = p_current_cycle
  LEFT JOIN public.contacts c ON c.organization_id = o.id
  LEFT JOIN public.interactions i ON i.contact_id = c.id
  WHERE p_prev.cycle = p_prev_cycle
    AND p_prev.stage IN ('fulfilled','active','committed')
    AND (p_cur.id IS NULL OR p_cur.stage IN ('prospect','lapsed','declined'))
  GROUP BY o.id, o.name, p_prev.value, p_prev.tier, p_prev.primary_contact_id
  ORDER BY p_prev.value DESC NULLS LAST;
$$;

CREATE OR REPLACE FUNCTION public.find_warm_intros(p_target_org_id uuid, p_max_hops int DEFAULT 2)
RETURNS TABLE (
  contact_id uuid,
  first_name text,
  last_name text,
  role text,
  organization text,
  relationship_score int,
  depth int,
  path_score numeric
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH RECURSIVE hops AS (
    SELECT c.id AS contact_id, 0 AS depth, ARRAY[c.id] AS path, 100::numeric AS score
    FROM public.contacts c
    JOIN public.contact_tags ct ON ct.contact_id = c.id
    JOIN public.tags t ON t.id = ct.tag_id
    WHERE lower(t.name) = 'current board'
    UNION ALL
    SELECT
      CASE WHEN cr.from_contact_id = h.contact_id THEN cr.to_contact_id
           ELSE cr.from_contact_id END,
      h.depth + 1,
      h.path || (CASE WHEN cr.from_contact_id = h.contact_id THEN cr.to_contact_id ELSE cr.from_contact_id END),
      h.score - 30 + COALESCE(cr.strength * 5, 0)
    FROM hops h
    JOIN public.contact_relationships cr
      ON (cr.from_contact_id = h.contact_id OR cr.to_contact_id = h.contact_id)
    WHERE h.depth < p_max_hops
      AND NOT (
        (CASE WHEN cr.from_contact_id = h.contact_id THEN cr.to_contact_id ELSE cr.from_contact_id END)
        = ANY(h.path)
      )
  )
  SELECT DISTINCT ON (c.id)
    c.id, c.first_name, c.last_name, c.role, c.organization,
    s.relationship_score, h.depth, h.score
  FROM hops h
  JOIN public.contacts c ON c.id = h.contact_id
  LEFT JOIN public.v_contact_signals s ON s.contact_id = c.id
  WHERE c.organization_id = p_target_org_id
    AND h.depth > 0
  ORDER BY c.id, h.score DESC
  LIMIT 20;
$$;

CREATE OR REPLACE FUNCTION public.org_network_summary(p_org_id uuid)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT jsonb_build_object(
    'org_name',            o.name,
    'target_tier',         o.target_tier,
    'contact_count',       (SELECT COUNT(*) FROM public.contacts WHERE organization_id = p_org_id),
    'alumni_count',        (SELECT COUNT(*) FROM public.contacts c
                            JOIN public.alumni_profile ap ON ap.contact_id = c.id
                            WHERE c.organization_id = p_org_id),
    'total_sponsored',     (SELECT COALESCE(SUM(ec.sponsorship_value), 0)
                            FROM public.event_contacts ec
                            JOIN public.contacts c ON c.id = ec.contact_id
                            WHERE c.organization_id = p_org_id),
    'warmest_contact_id',  (SELECT s.contact_id FROM public.v_contact_signals s
                            JOIN public.contacts c ON c.id = s.contact_id
                            WHERE c.organization_id = p_org_id
                            ORDER BY s.relationship_score DESC NULLS LAST LIMIT 1),
    'partnership_count',   (SELECT COUNT(*) FROM public.partnerships WHERE organization_id = p_org_id),
    'active_partnership_stages', (SELECT COALESCE(jsonb_agg(DISTINCT stage), '[]'::jsonb)
                                  FROM public.partnerships
                                  WHERE organization_id = p_org_id
                                    AND stage NOT IN ('fulfilled','declined','lapsed'))
  )
  FROM public.organizations o
  WHERE o.id = p_org_id;
$$;

GRANT EXECUTE ON FUNCTION
  public.alumni_at_company(uuid, int),
  public.engagement_ranking(text, int),
  public.sponsor_history(uuid),
  public.lapsed_sponsors(text, text),
  public.find_warm_intros(uuid, int),
  public.org_network_summary(uuid)
TO authenticated;
