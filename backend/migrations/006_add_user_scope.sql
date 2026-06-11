-- Scope uploads and report_index to authenticated users.
-- Full reports remain in MongoDB; this table powers the history list.

alter table if exists public.uploads
  add column if not exists user_id uuid;

alter table if exists public.report_index
  add column if not exists user_id uuid,
  add column if not exists target_base_url text,
  add column if not exists endpoints_total int not null default 0,
  add column if not exists test_cases_total int not null default 0,
  add column if not exists severity_counts jsonb not null default '{}'::jsonb;

create index if not exists idx_uploads_user_id on public.uploads (user_id);

create index if not exists idx_report_index_user_created
  on public.report_index (user_id, created_at desc);
