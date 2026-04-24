-- Reusable updated_at trigger function
create or replace function public.handle_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

-- Contacts table
create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  first_name text,
  last_name text,
  email text unique,
  phone text,
  organization text,
  role text,
  source text,
  notes text,
  email_subscribed boolean not null default true,
  sms_subscribed boolean not null default true,
  email_unsubscribed_at timestamptz,
  sms_unsubscribed_at timestamptz,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_contacts_email on public.contacts(email);
create index idx_contacts_phone on public.contacts(phone);
create index idx_contacts_organization on public.contacts(organization);

create trigger contacts_updated_at
  before update on public.contacts
  for each row execute function public.handle_updated_at();
