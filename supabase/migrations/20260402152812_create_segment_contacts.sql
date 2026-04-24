create table public.segment_contacts (
  segment_id uuid not null references public.segments(id) on delete cascade,
  contact_id uuid not null references public.contacts(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (segment_id, contact_id)
);

create index idx_segment_contacts_contact on public.segment_contacts(contact_id);
