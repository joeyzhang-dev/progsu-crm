-- ============================================================================
-- Tier 2 schema (plans/09-feature-roadmap.md)
-- organizations + contact_relationships + alumni_profile + partnerships +
-- resolver trigger for contacts.organization_id, partnership→event_contacts
-- sync trigger, v_contact_signals view, audit triggers on all new tables.
-- ============================================================================

-- organizations -------------------------------------------------------------

CREATE TABLE public.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  domain text UNIQUE,
  aliases text[] NOT NULL DEFAULT '{}',
  kind text CHECK (kind IN ('company','university','nonprofit','agency','other')),
  target_tier text CHECK (target_tier IN ('dream','target','opportunistic','none')) DEFAULT 'none',
  notes text,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX idx_organizations_canonical
  ON public.organizations (public.normalize_org(name));
CREATE INDEX idx_org_name_trgm
  ON public.organizations USING gin (lower(name) gin_trgm_ops);

CREATE TRIGGER organizations_updated_at
  BEFORE UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated full access" ON public.organizations
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TRIGGER trg_audit_organizations
  AFTER INSERT OR UPDATE OR DELETE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.fn_audit_row();

-- contacts.organization_id FK + resolver ------------------------------------

ALTER TABLE public.contacts
  ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_contacts_org_id ON public.contacts(organization_id);

CREATE OR REPLACE FUNCTION public.resolve_organization_id(p_raw text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $resolve$
DECLARE
  v_canonical text := public.normalize_org(p_raw);
  v_id uuid;
BEGIN
  IF v_canonical IS NULL OR v_canonical = '' THEN
    RETURN NULL;
  END IF;
  SELECT id INTO v_id FROM public.organizations
    WHERE public.normalize_org(name) = v_canonical LIMIT 1;
  IF v_id IS NOT NULL THEN RETURN v_id; END IF;
  SELECT id INTO v_id FROM public.organizations
    WHERE v_canonical = ANY(SELECT public.normalize_org(x) FROM unnest(aliases) x)
    LIMIT 1;
  IF v_id IS NOT NULL THEN RETURN v_id; END IF;
  INSERT INTO public.organizations (name) VALUES (v_canonical)
    ON CONFLICT DO NOTHING
    RETURNING id INTO v_id;
  IF v_id IS NULL THEN
    SELECT id INTO v_id FROM public.organizations
      WHERE public.normalize_org(name) = v_canonical LIMIT 1;
  END IF;
  RETURN v_id;
END $resolve$;

GRANT EXECUTE ON FUNCTION public.resolve_organization_id(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.trg_contacts_resolve_org()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $trg$
BEGIN
  IF (TG_OP = 'INSERT' AND NEW.organization IS NOT NULL)
     OR (TG_OP = 'UPDATE' AND NEW.organization IS DISTINCT FROM OLD.organization) THEN
    NEW.organization_id := public.resolve_organization_id(NEW.organization);
  END IF;
  RETURN NEW;
END $trg$;

CREATE TRIGGER trg_contacts_resolve_org
  BEFORE INSERT OR UPDATE ON public.contacts
  FOR EACH ROW EXECUTE FUNCTION public.trg_contacts_resolve_org();

-- contact_relationships -----------------------------------------------------

CREATE TABLE public.contact_relationships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  from_contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  to_contact_id   uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN
    ('referred','introduced_us_to','classmate','coworker','manager','mentor_of','friend')),
  strength smallint CHECK (strength BETWEEN 1 AND 5),
  context text,
  established_at date,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (from_contact_id <> to_contact_id),
  UNIQUE (from_contact_id, to_contact_id, type)
);
CREATE INDEX idx_cr_from ON public.contact_relationships(from_contact_id, type);
CREATE INDEX idx_cr_to   ON public.contact_relationships(to_contact_id, type);

ALTER TABLE public.contact_relationships ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated full access" ON public.contact_relationships
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TRIGGER trg_audit_contact_relationships
  AFTER INSERT OR UPDATE OR DELETE ON public.contact_relationships
  FOR EACH ROW EXECUTE FUNCTION public.fn_audit_row();

-- alumni_profile -----------------------------------------------------------

CREATE TABLE public.alumni_profile (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid NOT NULL UNIQUE REFERENCES public.contacts(id) ON DELETE CASCADE,
  class_year smallint,
  major text,
  progsu_roles text[] NOT NULL DEFAULT '{}',
  graduated boolean NOT NULL DEFAULT true,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_alumni_year ON public.alumni_profile(class_year);

CREATE TRIGGER alumni_profile_updated_at
  BEFORE UPDATE ON public.alumni_profile
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

ALTER TABLE public.alumni_profile ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated full access" ON public.alumni_profile
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TRIGGER trg_audit_alumni_profile
  AFTER INSERT OR UPDATE OR DELETE ON public.alumni_profile
  FOR EACH ROW EXECUTE FUNCTION public.fn_audit_row();

-- partnerships --------------------------------------------------------------

CREATE TABLE public.partnerships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  primary_contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  event_id uuid REFERENCES public.events(id) ON DELETE SET NULL,
  cycle text,
  stage text NOT NULL CHECK (stage IN
    ('prospect','qualified','pitched','negotiating','committed','active','fulfilled','lapsed','declined')),
  value numeric,
  tier text,
  stage_changed_at timestamptz NOT NULL DEFAULT now(),
  owner text,
  next_step text,
  next_followup_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_partnerships_org_cycle ON public.partnerships(organization_id, cycle);
CREATE INDEX idx_partnerships_stage ON public.partnerships(stage)
  WHERE stage NOT IN ('fulfilled','declined','lapsed');

CREATE TRIGGER partnerships_updated_at
  BEFORE UPDATE ON public.partnerships
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

ALTER TABLE public.partnerships ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated full access" ON public.partnerships
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TRIGGER trg_audit_partnerships
  AFTER INSERT OR UPDATE OR DELETE ON public.partnerships
  FOR EACH ROW EXECUTE FUNCTION public.fn_audit_row();

-- stage_changed_at auto-stamp on stage change
CREATE OR REPLACE FUNCTION public.trg_partnerships_stamp_stage_change()
RETURNS trigger
LANGUAGE plpgsql AS $stamp$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.stage IS DISTINCT FROM NEW.stage THEN
    NEW.stage_changed_at := now();
  END IF;
  RETURN NEW;
END $stamp$;

CREATE TRIGGER trg_partnerships_stage_stamp
  BEFORE UPDATE ON public.partnerships
  FOR EACH ROW EXECUTE FUNCTION public.trg_partnerships_stamp_stage_change();

-- partnerships → event_contacts sync on commit
CREATE OR REPLACE FUNCTION public.trg_partnerships_sync_event()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $sync$
BEGIN
  IF NEW.stage = 'committed'
     AND NEW.event_id IS NOT NULL
     AND NEW.primary_contact_id IS NOT NULL
     AND (TG_OP = 'INSERT'
          OR OLD.stage IS DISTINCT FROM 'committed'
          OR OLD.event_id IS DISTINCT FROM NEW.event_id
          OR OLD.primary_contact_id IS DISTINCT FROM NEW.primary_contact_id)
  THEN
    INSERT INTO public.event_contacts (event_id, contact_id, role, sponsorship_tier, sponsorship_value, notes)
    VALUES (NEW.event_id, NEW.primary_contact_id, 'sponsor', NEW.tier, NEW.value, NEW.notes)
    ON CONFLICT (event_id, contact_id) DO UPDATE SET
      sponsorship_tier  = COALESCE(EXCLUDED.sponsorship_tier,  public.event_contacts.sponsorship_tier),
      sponsorship_value = COALESCE(EXCLUDED.sponsorship_value, public.event_contacts.sponsorship_value),
      notes             = COALESCE(EXCLUDED.notes,             public.event_contacts.notes);
  END IF;
  RETURN NEW;
END $sync$;

CREATE TRIGGER trg_partnerships_sync_event_contacts
  AFTER INSERT OR UPDATE ON public.partnerships
  FOR EACH ROW EXECUTE FUNCTION public.trg_partnerships_sync_event();

-- v_contact_signals view ----------------------------------------------------

CREATE OR REPLACE VIEW public.v_contact_signals AS
SELECT
  c.id AS contact_id,
  MAX(i.occurred_at) AS last_interaction_at,
  COUNT(*) FILTER (WHERE i.occurred_at > now() - interval '90 days') AS interactions_90d,
  COUNT(*) FILTER (WHERE i.sentiment = 'positive' AND i.occurred_at > now() - interval '365 days') AS positive_1y,
  LEAST(100,
    CASE WHEN MAX(i.occurred_at) IS NULL THEN 0
         ELSE GREATEST(0, 50 - ((now()::date - MAX(i.occurred_at)::date) / 7)) END
    + LEAST(30, (COUNT(*) FILTER (WHERE i.occurred_at > now() - interval '180 days'))::int * 5)
    + LEAST(20, (COUNT(*) FILTER (WHERE i.sentiment = 'positive'))::int * 3)
  )::int AS relationship_score
FROM public.contacts c
LEFT JOIN public.interactions i ON i.contact_id = c.id
GROUP BY c.id;

GRANT SELECT ON public.v_contact_signals TO authenticated;
