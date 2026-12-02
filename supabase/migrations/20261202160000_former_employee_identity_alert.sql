create table if not exists public.employee_identity_index (
  data_app_id bigint primary key references public.data_app(id) on delete cascade,
  identity_hmac text not null check (identity_hmac ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists employee_identity_index_hmac_idx
  on public.employee_identity_index (identity_hmac);

create table if not exists public.ats_application_identity_checks (
  application_id uuid primary key references public.ats_applications(id) on delete cascade,
  identity_hmac text not null check (identity_hmac ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);

alter table public.ats_applications
  add column if not exists former_employee_match boolean not null default false,
  add column if not exists former_employee_statuses text[] not null default '{}',
  add column if not exists former_employee_checked_at timestamptz;

revoke all on public.employee_identity_index from anon, authenticated;
revoke all on public.ats_application_identity_checks from anon, authenticated;
alter table public.employee_identity_index enable row level security;
alter table public.ats_application_identity_checks enable row level security;

notify pgrst, 'reload schema';