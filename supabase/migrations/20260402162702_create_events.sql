CREATE TABLE public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  type text NOT NULL CHECK (type IN ('hackathon', 'workshop', 'meetup', 'info_session', 'career_fair', 'social', 'other')),
  date timestamptz,
  end_date timestamptz,
  location text,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER events_updated_at
  BEFORE UPDATE ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TABLE public.event_contacts (
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('sponsor', 'speaker', 'mentor', 'judge', 'volunteer', 'attendee', 'organizer', 'partner')),
  sponsorship_tier text,
  sponsorship_value numeric,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, contact_id)
);

CREATE INDEX idx_event_contacts_contact ON public.event_contacts(contact_id);
