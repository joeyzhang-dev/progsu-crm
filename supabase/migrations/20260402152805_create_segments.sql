create table public.segments (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  type text not null check (type in ('static', 'dynamic')),
  filter_definition jsonb,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger segments_updated_at
  before update on public.segments
  for each row execute function public.handle_updated_at();
