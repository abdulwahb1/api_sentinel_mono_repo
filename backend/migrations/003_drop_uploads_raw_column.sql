-- Stop persisting raw Swagger JSON; only parsed endpoints remain (team policy).

alter table if exists public.uploads
  drop column if exists raw;
