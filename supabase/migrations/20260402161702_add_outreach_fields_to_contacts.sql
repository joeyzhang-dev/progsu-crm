ALTER TABLE public.contacts
  ADD COLUMN owner text,
  ADD COLUMN warmth text CHECK (warmth IN ('cold', 'warm', 'hot')),
  ADD COLUMN status text CHECK (status IN ('lead', 'contacted', 'in_conversation', 'committed', 'closed', 'inactive')),
  ADD COLUMN linkedin_url text,
  ADD COLUMN preferred_contact_method text,
  ADD COLUMN referred_by uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  ADD COLUMN sponsorship_tier text,
  ADD COLUMN sponsorship_value numeric,
  ADD COLUMN next_followup_at timestamptz,
  ADD COLUMN next_step text;
