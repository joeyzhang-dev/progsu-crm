-- Enable RLS on Phase 1 tables
alter table public.contacts enable row level security;
alter table public.tags enable row level security;
alter table public.contact_tags enable row level security;

-- Authenticated users have full access (internal tool)
create policy "Authenticated full access" on public.contacts
  for all to authenticated using (true) with check (true);

create policy "Authenticated full access" on public.tags
  for all to authenticated using (true) with check (true);

create policy "Authenticated full access" on public.contact_tags
  for all to authenticated using (true) with check (true);
