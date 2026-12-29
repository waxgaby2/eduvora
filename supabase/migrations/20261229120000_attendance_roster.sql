-- Roll-call roster for the assigned class teacher: returns internal student IDs
-- (needed to save attendance) for one class and arm. Read-only; refused to anyone else.
create or replace function public.attendance_roster(p_class uuid, p_arm uuid)
returns table (student_id uuid, admission_no text, full_name text, gender text, department text)
language plpgsql stable security definer set search_path to '' as $$
begin
  if not public.is_class_teacher(p_class, p_arm) then
    raise exception 'Only the assigned class teacher can view this roll call';
  end if;
  return query
  select st.id, st.student_id, st.full_name, st.gender, d.name
  from public.students st
  left join public.class_departments d on d.id = st.department_id
  where st.class_id = p_class and st.arm_id is not distinct from p_arm and st.status = 'active'
  order by st.full_name;
end $$;

revoke execute on function public.attendance_roster(uuid, uuid) from public, anon;
grant execute on function public.attendance_roster(uuid, uuid) to authenticated;
