ALTER TABLE public.interactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated full access" ON public.interactions
  FOR ALL TO authenticated USING (true) WITH CHECK (true);
