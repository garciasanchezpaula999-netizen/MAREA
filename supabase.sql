-- Marea: tabla de tareas privada para cada usuaria
create table if not exists public.tareas (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);
alter table public.tareas enable row level security;
drop policy if exists "solo mis tareas" on public.tareas;
create policy "solo mis tareas" on public.tareas
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create index if not exists tareas_updated on public.tareas (user_id, updated_at);
