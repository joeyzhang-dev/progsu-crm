CREATE TABLE public.interactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('email', 'call', 'meeting', 'text', 'linkedin', 'event', 'other')),
  direction text NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  subject text,
  summary text,
  outcome text,
  sentiment text CHECK (sentiment IN ('positive', 'neutral', 'negative')),
  action_items text,
  contacted_by text,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_interactions_contact ON public.interactions(contact_id);
CREATE INDEX idx_interactions_occurred ON public.interactions(occurred_at);
