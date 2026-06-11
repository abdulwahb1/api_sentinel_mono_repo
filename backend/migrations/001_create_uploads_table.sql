-- Migration: create uploads table for API Sentinel
-- This matches the shape used in app.routes.upload

create table if not exists public.uploads (
  id uuid primary key,
  raw jsonb not null,
  endpoints jsonb not null,
  created_at timestamptz not null default now()
);

-- Helpful index for querying by creation time
create index if not exists idx_uploads_created_at on public.uploads (created_at desc);

