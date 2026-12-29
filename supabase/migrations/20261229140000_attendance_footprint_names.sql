-- Names are saved at the moment of the action, so later renames do not change history.
-- Submitted days carry the submitting teacher's name; corrections carry the school's name
-- (the school login is the account owner). A future multi-admin feature can add the admin's role here.
alter table public.attendance_days add column if not exists submitted_by_name text;
alter table public.attendance_corrections add column if not exists corrected_by_name text;

create or replace function public.submit_attendance(p_class uuid, p_arm uuid, p_date date)
returns integer language plpgsql security definer set search_path to '' as $$
declare
  v_school uuid; v_day uuid; v_status text; v_missing integer; v_count integer; v_name text;
begin
  select c.school_id into v_school from public.classes c where c.id = p_class;
  if v_school is null then raise exception 'Class not found'; end if;

  if not public.is_class_teacher(p_class, p_arm) then
    raise exception 'Only the assigned class teacher can submit attendance for this class';
  end if;

  if p_date > public.school_today(v_school) then
    raise exception 'Attendance cannot be submitted for a future date';
  end if;

  select d.id, d.status into v_day, v_status from public.attendance_days d
  where d.class_id = p_class and d.arm_id is not distinct from p_arm and d.attendance_date = p_date;
  if v_day is null then raise exception 'Nothing has been saved for this class on that date yet'; end if;
  if v_status = 'submitted' then raise exception 'This attendance has already been submitted'; end if;

  select count(*) into v_missing from public.students st
  where st.school_id = v_school and st.class_id = p_class and st.arm_id is not distinct from p_arm and st.status = 'active'
    and not exists (select 1 from public.attendance_records r
                    where r.student_id = st.id and r.attendance_date = p_date and r.attendance_day_id = v_day);
  if v_missing > 0 then
    raise exception '% student(s) have no attendance status yet. Mark everyone before submitting', v_missing;
  end if;

  select coalesce(nullif(btrim(t.full_name), ''), 'Unknown teacher') into v_name
  from public.teachers t where t.id = (select auth.uid());

  update public.attendance_days
  set status = 'submitted', submitted_at = now(), submitted_by = (select auth.uid()), submitted_by_name = v_name
  where id = v_day;

  select count(*) into v_count from public.attendance_records where attendance_day_id = v_day;
  return v_count;
end $$;

create or replace function public.correct_attendance(p_record uuid, p_status text, p_reason text)
returns void language plpgsql security definer set search_path to '' as $$
declare r public.attendance_records; v_name text;
begin
  select * into r from public.attendance_records where id = p_record;
  if r.id is null then raise exception 'Record not found'; end if;
  if not public.is_school_admin(r.school_id) then raise exception 'Only the school administrator can correct attendance'; end if;
  if not public.is_day_submitted(r.attendance_day_id) then raise exception 'This attendance has not been submitted yet'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then raise exception 'Please give a reason of at least 5 characters'; end if;
  if r.status = p_status then raise exception 'Status is unchanged'; end if;

  -- The school administrator is the account owner, so the school's name is used
  select coalesce(nullif(btrim(s.school_name), ''), 'School administrator') into v_name
  from public.schools s where s.id = r.school_id;

  update public.attendance_records set status = p_status, marked_by = (select auth.uid()), marked_at = now() where id = p_record;
  insert into public.attendance_corrections (school_id, record_id, old_status, new_status, reason, corrected_by, corrected_by_name)
  values (r.school_id, p_record, r.status, p_status, p_reason, (select auth.uid()), v_name);
end $$;
