alter table if exists public.uploads
  add column if not exists selected_endpoints jsonb not null default '[]'::jsonb;
