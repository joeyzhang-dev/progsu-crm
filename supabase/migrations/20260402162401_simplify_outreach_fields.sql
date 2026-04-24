-- Drop columns that don't pull their weight
ALTER TABLE public.contacts DROP COLUMN IF EXISTS warmth;
ALTER TABLE public.contacts DROP COLUMN IF EXISTS preferred_contact_method;
ALTER TABLE public.contacts DROP COLUMN IF EXISTS sponsorship_tier;
ALTER TABLE public.contacts DROP COLUMN IF EXISTS sponsorship_value;

-- Change referred_by from UUID FK to plain text
ALTER TABLE public.contacts DROP COLUMN IF EXISTS referred_by;
ALTER TABLE public.contacts ADD COLUMN referred_by text;

-- Simplify status check constraint
ALTER TABLE public.contacts DROP CONSTRAINT IF EXISTS contacts_status_check;
ALTER TABLE public.contacts ADD CONSTRAINT contacts_status_check CHECK (status IN ('lead', 'active', 'inactive', 'churned'));

-- Drop warmth check constraint
ALTER TABLE public.contacts DROP CONSTRAINT IF EXISTS contacts_warmth_check;
