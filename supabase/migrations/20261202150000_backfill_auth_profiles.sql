insert into public.user_profiles (id, email, full_name, role, is_active)
select
  u.id,
  lower(u.email),
  coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', ''),
  case r.role when 'admin' then 'admin' when 'recruiter' then 'hr' else 'hr' end,
  r.role in ('admin', 'recruiter')
from auth.users u
left join public.ats_user_roles r on r.user_id = u.id
where u.email is not null
on conflict (id) do nothing;