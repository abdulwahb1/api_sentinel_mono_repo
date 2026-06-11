-- Persist user-selected endpoint subset for scan (max 5 enforced in API).

alter table if exists public.uploads
  add column if not exists selected_endpoints jsonb not null default '[]'::jsonb;
