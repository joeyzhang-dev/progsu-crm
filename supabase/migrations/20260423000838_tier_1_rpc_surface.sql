-- ============================================================================
-- Tier 1 — Typed RPC surface (plans/09-feature-roadmap.md)
-- NOT VALID on CHECKs so existing data is grandfathered; enforced on new writes.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS citext;

ALTER TABLE public.tags
  ADD COLUMN IF NOT EXISTS is_core boolean NOT NULL DEFAULT false;

DROP TYPE IF EXISTS public.rpc_result CASCADE;
CREATE TYPE public.rpc_result AS (
  action   text,
  entity   jsonb,
  warnings text[]
);

-- Normalization helpers -------------------------------------------------------

CREATE OR REPLACE FUNCTION public.util_title_case(s text)
RETURNS text LANGUAGE sql IMMUTABLE
SET search_path = public, pg_temp AS $$
  SELECT CASE WHEN s IS NULL THEN NULL
    ELSE regexp_replace(initcap(lower(trim(s))), '\s+', ' ', 'g') END
$$;

CREATE OR REPLACE FUNCTION public.util_normalize_email(s text)
RETURNS text LANGUAGE sql IMMUTABLE
SET search_path = public, pg_temp AS $$
  SELECT NULLIF(lower(btrim(s)), '')
$$;

CREATE OR REPLACE FUNCTION public.util_normalize_phone(s text)
RETURNS text LANGUAGE plpgsql IMMUTABLE
SET search_path = public, pg_temp AS $$
DECLARE d text;
BEGIN
  IF s IS NULL OR btrim(s) = '' THEN RETURN NULL; END IF;
  d := regexp_replace(s, '[^\d+]', '', 'g');
  IF left(d, 1) = '+' THEN RETURN d; END IF;
  IF length(d) = 10 THEN RETURN '+1' || d; END IF;
  IF length(d) = 11 AND left(d, 1) = '1' THEN RETURN '+' || d; END IF;
  RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.normalize_org(s text)
RETURNS text LANGUAGE sql IMMUTABLE
SET search_path = public, pg_temp AS $$
  SELECT CASE WHEN s IS NULL THEN NULL ELSE
    regexp_replace(
      regexp_replace(
        regexp_replace(initcap(lower(trim(s))), '\s+', ' ', 'g'),
        '\s+(Inc|Llc|Ltd|Corp|Co|Corporation|Incorporated)\.?$', '', 'i'),
      '\s+', ' ', 'g')
  END
$$;

-- Generated canonical-org column + fuzzy indexes ------------------------------

ALTER TABLE public.contacts
  ADD COLUMN IF NOT EXISTS organization_canonical text
  GENERATED ALWAYS AS (public.normalize_org(organization)) STORED;

CREATE INDEX IF NOT EXISTS idx_contacts_org_canonical
  ON public.contacts(organization_canonical);

CREATE INDEX IF NOT EXISTS idx_contacts_email_trgm
  ON public.contacts USING gin (lower(email) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_contacts_first_trgm
  ON public.contacts USING gin (lower(first_name) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_contacts_last_trgm
  ON public.contacts USING gin (lower(last_name) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_contacts_org_trgm
  ON public.contacts USING gin (lower(organization) gin_trgm_ops);

-- CHECK constraints (NOT VALID — grandfather existing rows) -------------------

DO $constraints$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'contacts_email_fmt_chk') THEN
    ALTER TABLE public.contacts ADD CONSTRAINT contacts_email_fmt_chk
      CHECK (email IS NULL OR email ~* '^[^\s@]+@[^\s@]+\.[^\s@]+$') NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'contacts_phone_e164_chk') THEN
    ALTER TABLE public.contacts ADD CONSTRAINT contacts_phone_e164_chk
      CHECK (phone IS NULL OR phone ~ '^\+[1-9]\d{6,14}$') NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'contacts_linkedin_chk') THEN
    ALTER TABLE public.contacts ADD CONSTRAINT contacts_linkedin_chk
      CHECK (linkedin_url IS NULL OR linkedin_url ~* '^https?://([a-z0-9-]+\.)*linkedin\.com/') NOT VALID;
  END IF;
END $constraints$;

-- RPC 1: ingest_contact -------------------------------------------------------

CREATE OR REPLACE FUNCTION public.ingest_contact(
  p_email text,
  p_first_name text DEFAULT NULL,
  p_last_name text DEFAULT NULL,
  p_phone text DEFAULT NULL,
  p_organization text DEFAULT NULL,
  p_role text DEFAULT NULL,
  p_source text DEFAULT NULL,
  p_linkedin_url text DEFAULT NULL,
  p_note text DEFAULT NULL,
  p_tags text[] DEFAULT '{}',
  p_owner text DEFAULT NULL,
  p_status text DEFAULT NULL,
  p_referred_by text DEFAULT NULL,
  p_unknown_tag_policy text DEFAULT 'create'
) RETURNS public.rpc_result
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $ingest$
DECLARE
  v_email text := public.util_normalize_email(p_email);
  v_phone text := public.util_normalize_phone(p_phone);
  v_existed boolean;
  v_row public.contacts;
  v_warn text[] := '{}';
  v_tag_name text;
  v_tag_id uuid;
  v_today text := to_char(now(), 'YYYY-MM-DD');
  v_stamped text := CASE WHEN p_note IS NULL OR btrim(p_note) = '' THEN NULL
                         ELSE '[' || v_today || '] ' || btrim(p_note) END;
BEGIN
  IF v_email IS NULL THEN
    RAISE EXCEPTION 'ingest_contact requires email' USING ERRCODE = '22023';
  END IF;
  IF p_phone IS NOT NULL AND v_phone IS NULL THEN
    v_warn := v_warn || ('phone_unparseable:' || p_phone);
  END IF;

  SELECT EXISTS (SELECT 1 FROM public.contacts WHERE email = v_email) INTO v_existed;

  INSERT INTO public.contacts AS c
    (email, first_name, last_name, phone, organization, role, source,
     linkedin_url, notes, owner, status, referred_by)
  VALUES
    (v_email, p_first_name, p_last_name, v_phone, p_organization, p_role, p_source,
     p_linkedin_url, v_stamped, p_owner, p_status, p_referred_by)
  ON CONFLICT (email) DO UPDATE SET
    first_name   = COALESCE(EXCLUDED.first_name,   c.first_name),
    last_name    = COALESCE(EXCLUDED.last_name,    c.last_name),
    phone        = COALESCE(EXCLUDED.phone,        c.phone),
    organization = COALESCE(EXCLUDED.organization, c.organization),
    role         = COALESCE(EXCLUDED.role,         c.role),
    source       = COALESCE(EXCLUDED.source,       c.source),
    linkedin_url = COALESCE(EXCLUDED.linkedin_url, c.linkedin_url),
    owner        = COALESCE(EXCLUDED.owner,        c.owner),
    status       = COALESCE(EXCLUDED.status,       c.status),
    referred_by  = COALESCE(EXCLUDED.referred_by,  c.referred_by),
    notes = CASE
      WHEN EXCLUDED.notes IS NULL THEN c.notes
      WHEN c.notes IS NULL THEN EXCLUDED.notes
      ELSE c.notes || E'\n\n' || EXCLUDED.notes
    END
  RETURNING c.* INTO v_row;

  IF p_tags IS NOT NULL THEN
    FOREACH v_tag_name IN ARRAY p_tags LOOP
      v_tag_name := public.util_title_case(v_tag_name);
      CONTINUE WHEN v_tag_name IS NULL OR v_tag_name = '';
      SELECT id INTO v_tag_id FROM public.tags WHERE name = v_tag_name;
      IF v_tag_id IS NULL THEN
        IF p_unknown_tag_policy = 'reject' THEN
          RAISE EXCEPTION 'unknown_tag:%', v_tag_name USING ERRCODE = '23514';
        END IF;
        INSERT INTO public.tags(name, color, is_core)
          VALUES (v_tag_name, NULL, false)
          RETURNING id INTO v_tag_id;
        v_warn := v_warn || ('new_tag_created:' || v_tag_name);
      END IF;
      INSERT INTO public.contact_tags(contact_id, tag_id)
        VALUES (v_row.id, v_tag_id) ON CONFLICT DO NOTHING;
    END LOOP;
  END IF;

  RETURN (
    CASE WHEN v_existed THEN 'updated' ELSE 'created' END,
    to_jsonb(v_row),
    v_warn
  )::public.rpc_result;
END $ingest$;

-- RPC 2: log_interaction ------------------------------------------------------

CREATE OR REPLACE FUNCTION public.log_interaction(
  p_email text, p_type text, p_direction text,
  p_occurred_at timestamptz DEFAULT now(),
  p_subject text DEFAULT NULL, p_summary text DEFAULT NULL,
  p_outcome text DEFAULT NULL, p_sentiment text DEFAULT NULL,
  p_action_items text DEFAULT NULL, p_contacted_by text DEFAULT NULL
) RETURNS public.rpc_result
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $log$
DECLARE
  v_cid uuid;
  v_row public.interactions;
BEGIN
  SELECT id INTO v_cid FROM public.contacts WHERE email = public.util_normalize_email(p_email);
  IF v_cid IS NULL THEN
    RAISE EXCEPTION 'contact_not_found:%', p_email USING ERRCODE = 'P0002';
  END IF;
  INSERT INTO public.interactions
    (contact_id, type, direction, subject, summary, outcome, sentiment, action_items, contacted_by, occurred_at)
  VALUES
    (v_cid, p_type, p_direction, p_subject, p_summary, p_outcome, p_sentiment, p_action_items, p_contacted_by, p_occurred_at)
  RETURNING * INTO v_row;
  RETURN ('created', to_jsonb(v_row), '{}'::text[])::public.rpc_result;
END $log$;

-- RPC 3: link_to_event --------------------------------------------------------

CREATE OR REPLACE FUNCTION public.link_to_event(
  p_email text, p_event_name text, p_role text,
  p_sponsorship_tier text DEFAULT NULL,
  p_sponsorship_value numeric DEFAULT NULL,
  p_notes text DEFAULT NULL
) RETURNS public.rpc_result
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $link$
DECLARE
  v_cid uuid;
  v_eid uuid;
  v_existed boolean;
  v_row public.event_contacts;
BEGIN
  SELECT id INTO v_cid FROM public.contacts WHERE email = public.util_normalize_email(p_email);
  IF v_cid IS NULL THEN
    RAISE EXCEPTION 'contact_not_found:%', p_email USING ERRCODE = 'P0002';
  END IF;
  SELECT id INTO v_eid FROM public.events WHERE name = p_event_name;
  IF v_eid IS NULL THEN
    RAISE EXCEPTION 'event_not_found:%', p_event_name USING ERRCODE = 'P0002';
  END IF;
  SELECT EXISTS (SELECT 1 FROM public.event_contacts
                  WHERE event_id = v_eid AND contact_id = v_cid) INTO v_existed;

  INSERT INTO public.event_contacts AS ec
    (event_id, contact_id, role, sponsorship_tier, sponsorship_value, notes)
  VALUES
    (v_eid, v_cid, p_role, p_sponsorship_tier, p_sponsorship_value, p_notes)
  ON CONFLICT (event_id, contact_id) DO UPDATE SET
    role              = EXCLUDED.role,
    sponsorship_tier  = COALESCE(EXCLUDED.sponsorship_tier,  ec.sponsorship_tier),
    sponsorship_value = COALESCE(EXCLUDED.sponsorship_value, ec.sponsorship_value),
    notes             = COALESCE(EXCLUDED.notes,             ec.notes)
  RETURNING * INTO v_row;

  RETURN (
    CASE WHEN v_existed THEN 'updated' ELSE 'linked' END,
    to_jsonb(v_row),
    '{}'::text[]
  )::public.rpc_result;
END $link$;

-- RPC 4: unlink_event_contact -------------------------------------------------

CREATE OR REPLACE FUNCTION public.unlink_event_contact(p_email text, p_event_name text)
RETURNS public.rpc_result
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $unlink$
DECLARE
  v_row public.event_contacts;
BEGIN
  DELETE FROM public.event_contacts
    WHERE contact_id = (SELECT id FROM public.contacts WHERE email = public.util_normalize_email(p_email))
      AND event_id   = (SELECT id FROM public.events   WHERE name  = p_event_name)
  RETURNING * INTO v_row;
  IF v_row.event_id IS NULL THEN
    RETURN ('noop', NULL::jsonb, ARRAY['not_linked'])::public.rpc_result;
  END IF;
  RETURN ('unlinked', to_jsonb(v_row), '{}'::text[])::public.rpc_result;
END $unlink$;

-- RPC 5: add_note -------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.add_note(p_email text, p_note text)
RETURNS public.rpc_result
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $note$
DECLARE
  v_row public.contacts;
BEGIN
  UPDATE public.contacts SET notes =
    CASE WHEN notes IS NULL
         THEN '[' || to_char(now(), 'YYYY-MM-DD') || '] ' || btrim(p_note)
         ELSE notes || E'\n\n' || '[' || to_char(now(), 'YYYY-MM-DD') || '] ' || btrim(p_note)
    END
  WHERE email = public.util_normalize_email(p_email)
  RETURNING * INTO v_row;
  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'contact_not_found:%', p_email USING ERRCODE = 'P0002';
  END IF;
  RETURN ('appended', to_jsonb(v_row), '{}'::text[])::public.rpc_result;
END $note$;

-- RPC 6: set_followup ---------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_followup(p_email text, p_when timestamptz, p_next_step text)
RETURNS public.rpc_result
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $followup$
DECLARE
  v_row public.contacts;
BEGIN
  UPDATE public.contacts
     SET next_followup_at = p_when, next_step = p_next_step
   WHERE email = public.util_normalize_email(p_email)
  RETURNING * INTO v_row;
  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'contact_not_found:%', p_email USING ERRCODE = 'P0002';
  END IF;
  RETURN ('updated', to_jsonb(v_row), '{}'::text[])::public.rpc_result;
END $followup$;

-- RPC 7: tag_contact ----------------------------------------------------------

CREATE OR REPLACE FUNCTION public.tag_contact(p_email text, p_tag text, p_action text DEFAULT 'add')
RETURNS public.rpc_result
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $tagfn$
DECLARE
  v_cid uuid;
  v_tid uuid;
  v_name text := public.util_title_case(p_tag);
  v_warn text[] := '{}';
BEGIN
  SELECT id INTO v_cid FROM public.contacts WHERE email = public.util_normalize_email(p_email);
  IF v_cid IS NULL THEN
    RAISE EXCEPTION 'contact_not_found:%', p_email USING ERRCODE = 'P0002';
  END IF;
  IF p_action = 'remove' THEN
    DELETE FROM public.contact_tags
      WHERE contact_id = v_cid
        AND tag_id = (SELECT id FROM public.tags WHERE name = v_name);
    RETURN ('unlinked',
      jsonb_build_object('contact_id', v_cid, 'tag', v_name),
      '{}'::text[])::public.rpc_result;
  END IF;
  SELECT id INTO v_tid FROM public.tags WHERE name = v_name;
  IF v_tid IS NULL THEN
    INSERT INTO public.tags(name, is_core) VALUES (v_name, false)
      RETURNING id INTO v_tid;
    v_warn := v_warn || ('new_tag_created:' || v_name);
  END IF;
  INSERT INTO public.contact_tags(contact_id, tag_id) VALUES (v_cid, v_tid)
    ON CONFLICT DO NOTHING;
  RETURN ('linked',
    jsonb_build_object('contact_id', v_cid, 'tag', v_name, 'tag_id', v_tid),
    v_warn)::public.rpc_result;
END $tagfn$;

-- RPC 8: find_similar_contacts ------------------------------------------------

CREATE OR REPLACE FUNCTION public.find_similar_contacts(
  p_query text, p_threshold real DEFAULT 0.30, p_limit int DEFAULT 20
) RETURNS TABLE (
  contact_id uuid,
  match_score real,
  match_basis text[],
  email text,
  first_name text,
  last_name text,
  organization text
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $find$
  WITH q AS (SELECT lower(btrim(p_query)) AS qt)
  SELECT c.id,
    GREATEST(
      similarity(lower(coalesce(c.email, '')), q.qt),
      similarity(lower(coalesce(c.first_name || ' ' || c.last_name, '')), q.qt),
      similarity(lower(coalesce(c.organization, '')), q.qt),
      similarity(lower(coalesce(c.first_name, '')), q.qt),
      similarity(lower(coalesce(c.last_name, '')), q.qt)
    )::real AS score,
    ARRAY(SELECT x FROM (VALUES
      ('email',        similarity(lower(coalesce(c.email, '')),        q.qt)),
      ('full_name',    similarity(lower(coalesce(c.first_name || ' ' || c.last_name, '')), q.qt)),
      ('organization', similarity(lower(coalesce(c.organization, '')), q.qt))
    ) v(x, s) WHERE v.s >= p_threshold) AS basis,
    c.email, c.first_name, c.last_name, c.organization
  FROM public.contacts c, q
  WHERE c.email % q.qt
     OR c.first_name % q.qt
     OR c.last_name % q.qt
     OR c.organization % q.qt
     OR (c.first_name || ' ' || c.last_name) % q.qt
  ORDER BY score DESC
  LIMIT p_limit;
$find$;

GRANT EXECUTE ON FUNCTION
  public.ingest_contact(text, text, text, text, text, text, text, text, text, text[], text, text, text, text),
  public.log_interaction(text, text, text, timestamptz, text, text, text, text, text, text),
  public.link_to_event(text, text, text, text, numeric, text),
  public.unlink_event_contact(text, text),
  public.add_note(text, text),
  public.set_followup(text, timestamptz, text),
  public.tag_contact(text, text, text),
  public.find_similar_contacts(text, real, int)
TO authenticated;
