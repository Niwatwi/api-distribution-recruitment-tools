create table if not exists public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null default '',
  role text not null default 'hr'
    check (role in ('admin', 'hr', 'supervisor')),
  area_code text,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists user_profiles_role_area_idx
  on public.user_profiles (role, area_code);

insert into public.user_profiles (id, email, full_name, role, is_active)
select
  u.id,
  lower(u.email),
  coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', ''),
  case r.role when 'admin' then 'admin' else 'hr' end,
  true
from auth.users u
join public.ats_user_roles r on r.user_id = u.id
where u.email is not null
on conflict (id) do nothing;

create or replace function public.ats_has_role(required_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.user_profiles p
    where p.id = auth.uid()
      and p.is_active
      and (
        p.role = any(required_roles)
        or (p.role = 'hr' and 'recruiter' = any(required_roles))
      )
  );
$$;

create or replace function public.ats_current_area_code()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select upper(trim(p.area_code))
  from public.user_profiles p
  where p.id = auth.uid() and p.is_active and p.role = 'supervisor'
  limit 1;
$$;

create or replace function public.ats_sync_legacy_user_role()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'DELETE' then
    delete from public.ats_user_roles where user_id = old.id;
    return old;
  end if;

  if new.is_active and new.role in ('admin', 'hr') then
    insert into public.ats_user_roles (user_id, role)
    values (new.id, case new.role when 'admin' then 'admin' else 'recruiter' end)
    on conflict (user_id) do update
      set role = excluded.role;
  else
    delete from public.ats_user_roles where user_id = new.id;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists user_profiles_sync_legacy_role on public.user_profiles;
create trigger user_profiles_sync_legacy_role
  before insert or update or delete on public.user_profiles
  for each row execute function public.ats_sync_legacy_user_role();

create or replace function public.ats_create_user_profile()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.email is not null then
    insert into public.user_profiles (id, email, full_name)
    values (
      new.id,
      lower(new.email),
      coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '')
    )
    on conflict (id) do update
      set email = excluded.email,
          updated_at = now();
  end if;
  return new;
end;
$$;

drop trigger if exists auth_user_profile_created on auth.users;
create trigger auth_user_profile_created
  after insert or update on auth.users
  for each row execute function public.ats_create_user_profile();

alter table public.user_profiles enable row level security;
drop policy if exists user_profiles_read_self_or_admin on public.user_profiles;
create policy user_profiles_read_self_or_admin on public.user_profiles
  for select to authenticated
  using (id = auth.uid() or public.ats_has_role(array['admin']));

drop policy if exists user_profiles_admin_update on public.user_profiles;
create policy user_profiles_admin_update on public.user_profiles
  for update to authenticated
  using (public.ats_has_role(array['admin']))
  with check (public.ats_has_role(array['admin']));

grant select, update on public.user_profiles to authenticated;
revoke all on function public.ats_has_role(text[]) from public;
grant execute on function public.ats_has_role(text[]) to authenticated;
revoke all on function public.ats_current_area_code() from public;
grant execute on function public.ats_current_area_code() to authenticated;

drop policy if exists data_app_recruiter_access on public.data_app;
drop policy if exists data_app_read_access on public.data_app;
drop policy if exists data_app_hr_write on public.data_app;
create policy data_app_read_access on public.data_app
  for select to authenticated
  using (
    public.ats_has_role(array['admin', 'recruiter'])
    or (
      public.ats_has_role(array['supervisor'])
      and upper(trim(coalesce(area_code, ''))) = public.ats_current_area_code()
    )
  );
create policy data_app_hr_write on public.data_app
  for all to authenticated
  using (public.ats_has_role(array['admin', 'recruiter']))
  with check (public.ats_has_role(array['admin', 'recruiter']));

drop policy if exists area_targets_recruiter_access on public.area_targets;
drop policy if exists area_targets_read_access on public.area_targets;
drop policy if exists area_targets_hr_write on public.area_targets;
create policy area_targets_read_access on public.area_targets
  for select to authenticated
  using (
    public.ats_has_role(array['admin', 'recruiter'])
    or (
      public.ats_has_role(array['supervisor'])
      and upper(trim(area)) = public.ats_current_area_code()
    )
  );
create policy area_targets_hr_write on public.area_targets
  for all to authenticated
  using (public.ats_has_role(array['admin', 'recruiter']))
  with check (public.ats_has_role(array['admin', 'recruiter']));

notify pgrst, 'reload schema';