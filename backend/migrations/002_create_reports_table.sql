-- Migration: create reports table for API Sentinel
-- This matches the shape used in app.routes.scan and app.routes.report

create table if not exists public.reports (
  id uuid primary key,
  upload_id uuid,
  summary jsonb not null,
  risks jsonb not null,
  results jsonb not null,
  created_at timestamptz not null default now(),

  constraint fk_reports_upload
    foreign key (upload_id)
    references public.uploads (id)
    on delete set null
);

-- Useful indexes for lookups
create index if not exists idx_reports_upload_id on public.reports (upload_id);
create index if not exists idx_reports_created_at on public.reports (created_at desc);

