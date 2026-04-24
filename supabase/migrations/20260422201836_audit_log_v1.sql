-- Audit log table
CREATE TABLE public.audit_log (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  occurred_at   timestamptz NOT NULL DEFAULT now(),
  actor         text        NOT NULL,
  actor_source  text        NOT NULL CHECK (actor_source IN ('session','jwt','unknown')),
  op            text        NOT NULL CHECK (op IN ('INSERT','UPDATE','DELETE')),
  table_name    text        NOT NULL,
  row_pk        text        NOT NULL,
  row_before    jsonb,
  row_after     jsonb,
  changed_cols  text[]
);

CREATE INDEX audit_log_table_time_idx ON public.audit_log (table_name, occurred_at DESC);
CREATE INDEX audit_log_actor_time_idx ON public.audit_log (actor, occurred_at DESC);
CREATE INDEX audit_log_target_idx     ON public.audit_log (table_name, row_pk);

ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "authenticated read"   ON public.audit_log FOR SELECT TO authenticated USING (true);
CREATE POLICY "authenticated append" ON public.audit_log FOR INSERT TO authenticated WITH CHECK (true);

REVOKE UPDATE, DELETE ON public.audit_log FROM authenticated, anon;

-- Trigger function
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

  v_pk := CASE TG_TABLE_NAME
    WHEN 'contact_tags'     THEN (COALESCE(NEW,OLD)->>'contact_id')||':'||(COALESCE(NEW,OLD)->>'tag_id')
    WHEN 'segment_contacts' THEN (COALESCE(NEW,OLD)->>'segment_id')||':'||(COALESCE(NEW,OLD)->>'contact_id')
    WHEN 'event_contacts'   THEN (COALESCE(NEW,OLD)->>'event_id')||':'||(COALESCE(NEW,OLD)->>'contact_id')
    ELSE COALESCE(NEW,OLD)->>'id'
  END;

  INSERT INTO public.audit_log(actor, actor_source, op, table_name, row_pk, row_before, row_after, changed_cols)
  VALUES (v_actor, v_source, TG_OP, TG_TABLE_NAME, v_pk, v_before, v_after, v_changed);

  RETURN COALESCE(NEW, OLD);
END $fn$;

-- Attach triggers to every public table
DO $trg$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['contacts','tags','contact_tags','interactions',
                           'events','event_contacts','segments','segment_contacts']
  LOOP
    EXECUTE format(
      'CREATE TRIGGER trg_audit_%1$s
         AFTER INSERT OR UPDATE OR DELETE ON public.%1$I
         FOR EACH ROW EXECUTE FUNCTION public.fn_audit_row();', t);
  END LOOP;
END $trg$;

-- RPC for optional actor override (used by MCP SET LOCAL pattern + edge cases)
CREATE OR REPLACE FUNCTION public.set_actor(email text)
RETURNS void
LANGUAGE sql
AS $rpc$
  SELECT set_config('app.actor', email, true);
$rpc$;

GRANT EXECUTE ON FUNCTION public.set_actor(text) TO authenticated;
