ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_contacts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated full access" ON public.events
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Authenticated full access" ON public.event_contacts
  FOR ALL TO authenticated USING (true) WITH CHECK (true);
