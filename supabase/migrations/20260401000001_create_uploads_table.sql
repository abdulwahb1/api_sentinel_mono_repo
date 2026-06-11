-- Migration: create uploads table for API Sentinel

create table if not exists public.uploads (
  id uuid primary key,
  raw jsonb not null,
  endpoints jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_uploads_created_at on public.uploads (created_at desc);
