alter table public.ats_jobs
  add column if not exists employee_type text,
  add column if not exists area_code text;

create or replace function public.ats_sync_hired_application_to_dashboard()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  candidate_row public.ats_candidates%rowtype;
  job_row public.ats_jobs%rowtype;
  local_hired_date date;
begin
  if new.stage = 'hired' and new.review_status = 'approved' then
    select * into candidate_row
    from public.ats_candidates
    where id = new.candidate_id;

    select * into job_row
    from public.ats_jobs
    where id = new.job_id;

    local_hired_date := (new.updated_at at time zone 'Asia/Bangkok')::date;

    insert into public.data_app (
      date_stamp, day_num, month_num, year_num, employee_type, area_code,
      role, employee_id, fullname, email, version, status_app, con,
      status_report, remark, source_application_id
    ) values (
      local_hired_date,
      extract(day from local_hired_date)::integer,
      extract(month from local_hired_date)::integer,
      extract(year from local_hired_date)::integer,
      job_row.employee_type,
      job_row.area_code,
      job_row.title,
      'ATS-' || new.application_code,
      candidate_row.full_name,
      candidate_row.email,
      new.application_code,
      'รอลงงาน',
      'ATS:' || new.id::text,
      'ATS',
      'นำเข้าจากใบสมัคร ATS ที่ผ่านการอนุมัติและจ้างงานแล้ว',
      new.id
    )
    on conflict (source_application_id) do nothing;
  end if;

  return new;
end;
$$;

update public.data_app d
set
  employee_type = coalesce(j.employee_type, d.employee_type),
  area_code = coalesce(d.area_code, j.area_code),
  updated_at = now()
from public.ats_applications a
join public.ats_jobs j on j.id = a.job_id
where d.source_application_id = a.id
  and d.status_app = 'รอลงงาน';

notify pgrst, 'reload schema';