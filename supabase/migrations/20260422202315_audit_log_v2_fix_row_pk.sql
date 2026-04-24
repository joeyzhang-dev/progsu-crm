-- Fix: CASE for v_pk used COALESCE(NEW, OLD)->>'col', but NEW/OLD are row
-- types in a trigger context, not jsonb. The ->> operator only works on
-- jsonb. Reuse the already-built v_before/v_after jsonb snapshots instead.
CREATE OR REPLACE FUNCTION public.fn_audit_row()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_session_actor text := current_setting('app.actor', true);
  v_jwt_uid       text := (SELECT auth.uid())::text;
  v_actor         text;
  v_source        text;
  v_pk            text;
  v_before        jsonb;
  v_after         jsonb;
  v_changed       text[];
  v_row           jsonb;
BEGIN
  IF v_session_actor IS NOT NULL AND v_session_actor <> '' THEN
    v_actor := v_session_actor;  v_source := 'session';
  ELSIF v_jwt_uid IS NOT NULL THEN
    v_actor := v_jwt_uid;        v_source := 'jwt';
  ELSE
    v_actor := 'unknown';        v_source := 'unknown';
  END IF;

  IF TG_OP = 'DELETE' THEN
    v_before := to_jsonb(OLD); v_after := NULL;
  ELSIF TG_OP = 'INSERT' THEN
    v_before := NULL; v_after := to_jsonb(NEW);
  ELSE
    v_before := to_jsonb(OLD); v_after := to_jsonb(NEW);
    SELECT array_agg(key) INTO v_changed
    FROM jsonb_each(v_after) a
    WHERE a.value IS DISTINCT FROM (v_before -> a.key);
  END IF;

  v_row := COALESCE(v_after, v_before);

  v_pk := CASE TG_TABLE_NAME
    WHEN 'contact_tags'     THEN (v_row->>'contact_id')||':'||(v_row->>'tag_id')
    WHEN 'segment_contacts' THEN (v_row->>'segment_id')||':'||(v_row->>'contact_id')
    WHEN 'event_contacts'   THEN (v_row->>'event_id')||':'||(v_row->>'contact_id')
    ELSE v_row->>'id'
  END;

  INSERT INTO public.audit_log(actor, actor_source, op, table_name, row_pk, row_before, row_after, changed_cols)
  VALUES (v_actor, v_source, TG_OP, TG_TABLE_NAME, v_pk, v_before, v_after, v_changed);

  RETURN COALESCE(NEW, OLD);
END $fn$;
