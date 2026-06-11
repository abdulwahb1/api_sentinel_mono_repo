-- Full scan reports are stored in MongoDB.
-- Postgres keeps a lightweight index for relational queries and the FYP stack story.

create table if not exists public.report_index (
  id uuid primary key,
  upload_id uuid,
  vulnerabilities_total int not null default 0,
  created_at timestamptz not null default now(),

  constraint fk_report_index_upload
    foreign key (upload_id)
    references public.uploads (id)
    on delete set null
);

create index if not exists idx_report_index_upload_id on public.report_index (upload_id);
create index if not exists idx_report_index_created_at on public.report_index (created_at desc);
