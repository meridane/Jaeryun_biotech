alter table public.companies
  add column if not exists is_hyoksin boolean not null default false;
