-- Fix: util_title_case mangles acronyms ("HR" -> "Hr") and hyphenated-lowercase
-- tag names ("Pending Follow-up" -> "Pending Follow-Up"), which would produce
-- near-duplicate tags over time. Change lookup to case-insensitive; store new
-- tags as typed (trimmed). CLAUDE.md drives canonical naming on creation.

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
  v_tag_name_in text;
  v_tag_name_stored text;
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
    FOREACH v_tag_name_in IN ARRAY p_tags LOOP
      v_tag_name_in := btrim(v_tag_name_in);
      CONTINUE WHEN v_tag_name_in IS NULL OR v_tag_name_in = '';
      SELECT id, name INTO v_tag_id, v_tag_name_stored
        FROM public.tags WHERE lower(name) = lower(v_tag_name_in);
      IF v_tag_id IS NULL THEN
        IF p_unknown_tag_policy = 'reject' THEN
          RAISE EXCEPTION 'unknown_tag:%', v_tag_name_in USING ERRCODE = '23514';
        END IF;
        INSERT INTO public.tags(name, color, is_core)
          VALUES (v_tag_name_in, NULL, false)
          RETURNING id, name INTO v_tag_id, v_tag_name_stored;
        v_warn := v_warn || ('new_tag_created:' || v_tag_name_stored);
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

CREATE OR REPLACE FUNCTION public.tag_contact(p_email text, p_tag text, p_action text DEFAULT 'add')
RETURNS public.rpc_result
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $tagfn$
DECLARE
  v_cid uuid;
  v_tid uuid;
  v_name_in text := btrim(p_tag);
  v_name_stored text;
  v_warn text[] := '{}';
BEGIN
  SELECT id INTO v_cid FROM public.contacts WHERE email = public.util_normalize_email(p_email);
  IF v_cid IS NULL THEN
    RAISE EXCEPTION 'contact_not_found:%', p_email USING ERRCODE = 'P0002';
  END IF;
  IF p_action = 'remove' THEN
    DELETE FROM public.contact_tags
      WHERE contact_id = v_cid
        AND tag_id = (SELECT id FROM public.tags WHERE lower(name) = lower(v_name_in));
    RETURN ('unlinked',
      jsonb_build_object('contact_id', v_cid, 'tag', v_name_in),
      '{}'::text[])::public.rpc_result;
  END IF;
  SELECT id, name INTO v_tid, v_name_stored
    FROM public.tags WHERE lower(name) = lower(v_name_in);
  IF v_tid IS NULL THEN
    INSERT INTO public.tags(name, is_core) VALUES (v_name_in, false)
      RETURNING id, name INTO v_tid, v_name_stored;
    v_warn := v_warn || ('new_tag_created:' || v_name_stored);
  END IF;
  INSERT INTO public.contact_tags(contact_id, tag_id) VALUES (v_cid, v_tid)
    ON CONFLICT DO NOTHING;
  RETURN ('linked',
    jsonb_build_object('contact_id', v_cid, 'tag', v_name_stored, 'tag_id', v_tid),
    v_warn)::public.rpc_result;
END $tagfn$;
