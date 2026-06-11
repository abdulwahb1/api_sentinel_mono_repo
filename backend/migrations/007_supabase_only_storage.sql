-- Store raw uploads and full reports in Supabase (no MongoDB).

alter table if exists public.uploads
  add column if not exists raw_content jsonb,
  add column if not exists filename text;

alter table if exists public.reports
  add column if not exists user_id uuid;

create index if not exists idx_reports_user_id on public.reports (user_id);
