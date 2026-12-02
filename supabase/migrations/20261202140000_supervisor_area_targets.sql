drop policy if exists area_targets_supervisor_write on public.area_targets;
create policy area_targets_supervisor_write on public.area_targets
  for all to authenticated
  using (
    public.ats_has_role(array['supervisor'])
    and upper(trim(area)) = public.ats_current_area_code()
  )
  with check (
    public.ats_has_role(array['supervisor'])
    and upper(trim(area)) = public.ats_current_area_code()
  );