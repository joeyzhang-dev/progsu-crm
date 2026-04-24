alter table public.segments enable row level security;
alter table public.segment_contacts enable row level security;

create policy "Authenticated full access" on public.segments
  for all to authenticated using (true) with check (true);

create policy "Authenticated full access" on public.segment_contacts
  for all to authenticated using (true) with check (true);
