-- Attendance module, phase 1 (final state).
-- Saved attendance is a draft visible only to the class teacher. Submitting makes it
-- visible to the school admin, subject teachers of that arm, and the students concerned.
-- Writes go only through the RPCs below; tables are read-only for clients.

-- 1. School timezone, used for "today" and daily locking
alter table public.schools add column if not exists timezone text not null default 'Africa/Lagos';

-- 2. Composite key needed by attendance foreign keys
alter table public.academic_terms add constraint academic_terms_id_school_key unique (id, school_id);

-- 3. Tables
create table public.attendance_days (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  class_id uuid not null,
  arm_id uuid,
  attendance_date date not null,
  session_id uuid not null,
  term_id uuid not null,
  marked_by uuid not null,
  marked_at timestamptz not null default now(),
  status text not null default 'draft' check (status in ('draft', 'submitted')),
  submitted_at timestamptz,
  submitted_by uuid,
  constraint attendance_days_class_fk foreign key (class_id, school_id) references public.classes(id, school_id),
  constraint attendance_days_arm_fk foreign key (arm_id, class_id) references public.class_arms(id, class_id),
  constraint attendance_days_term_fk foreign key (term_id, school_id) references public.academic_terms(id, school_id),
  constraint attendance_days_session_fk foreign key (session_id, school_id) references public.academic_sessions(id, school_id),
  constraint attendance_days_id_school_key unique (id, school_id),
  constraint attendance_days_submit_consistent
    check ((status = 'submitted') = (submitted_at is not null and submitted_by is not null)),
  -- one roll call per class and arm per day; NULLS NOT DISTINCT covers arm-less classes
  constraint attendance_days_scope_key unique nulls not distinct (class_id, arm_id, attendance_date)
);

create table public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  attendance_day_id uuid not null,
  student_id uuid not null references public.students(id),
  class_id uuid not null,
  arm_id uuid,
  attendance_date date not null,
  status text not null check (status in ('present', 'absent', 'late', 'excused')),
  marked_by uuid not null,
  marked_at timestamptz not null default now(),
  constraint attendance_records_day_fk foreign key (attendance_day_id, school_id)
    references public.attendance_days(id, school_id),
  -- one record per student per school day, regardless of arm
  constraint attendance_records_student_date_key unique (student_id, attendance_date)
);
create index attendance_records_school_date_idx on public.attendance_records (school_id, attendance_date);
create index attendance_records_scope_idx on public.attendance_records (class_id, arm_id, attendance_date);

create table public.attendance_corrections (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id),
  record_id uuid not null references public.attendance_records(id),
  old_status text not null,
  new_status text not null check (new_status in ('present', 'absent', 'late', 'excused')),
  reason text not null check (char_length(btrim(reason)) >= 5),
  corrected_by uuid not null,
  corrected_at timestamptz not null default now()
);

-- 4. Helpers. SECURITY DEFINER avoids RLS recursion; search_path is pinned.
create or replace function public.current_school_id()
returns uuid language sql stable security definer set search_path to '' as $$
  select coalesce(
    (select s.id from public.schools s where s.id = (select auth.uid())),
    (select t.school_id from public.teachers t where t.id = (select auth.uid())),
    (select st.school_id from public.students st where st.id = (select auth.uid()))
  )
$$;

create or replace function public.is_school_admin(p_school uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select p_school = (select auth.uid()) and exists (select 1 from public.schools s where s.id = p_school)
$$;

create or replace function public.school_today(p_school uuid)
returns date language sql stable security definer set search_path to '' as $$
  select (now() at time zone coalesce((select s.timezone from public.schools s where s.id = p_school), 'Africa/Lagos'))::date
$$;

-- Class teacher: active assignment for this class and this exact arm (null = arm-less class)
create or replace function public.is_class_teacher(p_class uuid, p_arm uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (
    select 1 from public.class_teachers ct
    where ct.class_id = p_class and ct.teacher_id = (select auth.uid())
      and ct.ended_at is null and ct.arm_id is not distinct from p_arm
  )
$$;

-- Subject teacher: no wildcard. The assignment's arm must equal this arm.
create or replace function public.is_subject_teacher(p_class uuid, p_arm uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (
    select 1 from public.teacher_assignments ta
    where ta.class_id = p_class and ta.teacher_id = (select auth.uid())
      and ta.arm_id is not distinct from p_arm
  )
$$;

create or replace function public.is_day_submitted(p_day uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.attendance_days d where d.id = p_day and d.status = 'submitted')
$$;

-- 5. Row level security
alter table public.attendance_days enable row level security;
alter table public.attendance_records enable row level security;
alter table public.attendance_corrections enable row level security;

-- Class teacher sees their drafts; everyone else only submitted days
create policy attendance_days_read on public.attendance_days for select to authenticated
  using (public.is_class_teacher(class_id, arm_id)
         or (status = 'submitted' and (public.is_school_admin(school_id) or public.is_subject_teacher(class_id, arm_id))));

create policy attendance_days_student_read on public.attendance_days for select to authenticated
  using (status = 'submitted' and exists (
    select 1 from public.attendance_records r
    where r.attendance_day_id = attendance_days.id and r.student_id = (select auth.uid())));

create policy attendance_records_read on public.attendance_records for select to authenticated
  using (public.is_class_teacher(class_id, arm_id)
         or (public.is_day_submitted(attendance_day_id)
             and (public.is_school_admin(school_id) or public.is_subject_teacher(class_id, arm_id)
                  or student_id = (select auth.uid()))));

create policy attendance_corrections_read on public.attendance_corrections for select to authenticated
  using (public.is_school_admin(school_id));

revoke insert, update, delete on public.attendance_days, public.attendance_records, public.attendance_corrections
  from anon, authenticated;

-- 6. Class teacher saves a draft for today. Refused once submitted.
create or replace function public.mark_attendance(p_class uuid, p_arm uuid, p_date date, p_entries jsonb)
returns integer language plpgsql security definer set search_path to '' as $$
declare
  v_school uuid; v_session uuid; v_term uuid; v_day uuid; v_status text; v_count integer;
begin
  select c.school_id into v_school from public.classes c where c.id = p_class;
  if v_school is null then raise exception 'Class not found'; end if;

  if not public.is_class_teacher(p_class, p_arm) then
    raise exception 'Only the assigned class teacher can mark attendance for this class';
  end if;

  if p_date <> public.school_today(v_school) then
    raise exception 'Attendance can only be marked for today; past days are locked';
  end if;

  select s.id, t.id into v_session, v_term
  from public.academic_sessions s
  join public.academic_terms t on t.session_id = s.id and t.school_id = s.school_id
  where s.school_id = v_school and s.status = 'active' and t.status = 'active'
  limit 1;
  if v_term is null then raise exception 'No active term. Ask the school admin to start the term first'; end if;

  insert into public.attendance_days (school_id, class_id, arm_id, attendance_date, session_id, term_id, marked_by)
  values (v_school, p_class, p_arm, p_date, v_session, v_term, (select auth.uid()))
  on conflict on constraint attendance_days_scope_key do nothing;

  select d.id, d.status into v_day, v_status from public.attendance_days d
  where d.class_id = p_class and d.arm_id is not distinct from p_arm and d.attendance_date = p_date;

  if v_status = 'submitted' then
    raise exception 'This attendance has already been submitted. Ask the school administrator to correct it';
  end if;

  if exists (
    select 1 from jsonb_to_recordset(p_entries) as e(student_id uuid, status text)
    where not exists (
      select 1 from public.students st
      where st.id = e.student_id and st.school_id = v_school and st.class_id = p_class
        and st.arm_id is not distinct from p_arm and st.status = 'active')
  ) then
    raise exception 'One or more students are not in this class and arm';
  end if;

  insert into public.attendance_records (school_id, attendance_day_id, student_id, class_id, arm_id, attendance_date, status, marked_by)
  select v_school, v_day, e.student_id, p_class, p_arm, p_date, e.status, (select auth.uid())
  from jsonb_to_recordset(p_entries) as e(student_id uuid, status text)
  on conflict (student_id, attendance_date) do update
    set status = excluded.status, marked_by = excluded.marked_by, marked_at = now(),
        attendance_day_id = excluded.attendance_day_id, class_id = excluded.class_id, arm_id = excluded.arm_id;

  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- 7. Class teacher submits. Every active student in the arm must already have a status.
create or replace function public.submit_attendance(p_class uuid, p_arm uuid, p_date date)
returns integer language plpgsql security definer set search_path to '' as $$
declare
  v_school uuid; v_day uuid; v_status text; v_missing integer; v_count integer;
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

  update public.attendance_days
  set status = 'submitted', submitted_at = now(), submitted_by = (select auth.uid())
  where id = v_day;

  select count(*) into v_count from public.attendance_records where attendance_day_id = v_day;
  return v_count;
end $$;

-- 8. Admin correction. Submitted attendance only, reason required, always audited.
create or replace function public.correct_attendance(p_record uuid, p_status text, p_reason text)
returns void language plpgsql security definer set search_path to '' as $$
declare r public.attendance_records;
begin
  select * into r from public.attendance_records where id = p_record;
  if r.id is null then raise exception 'Record not found'; end if;
  if not public.is_school_admin(r.school_id) then raise exception 'Only the school administrator can correct attendance'; end if;
  if not public.is_day_submitted(r.attendance_day_id) then raise exception 'This attendance has not been submitted yet'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then raise exception 'Please give a reason of at least 5 characters'; end if;
  if r.status = p_status then raise exception 'Status is unchanged'; end if;

  update public.attendance_records set status = p_status, marked_by = (select auth.uid()), marked_at = now() where id = p_record;
  insert into public.attendance_corrections (school_id, record_id, old_status, new_status, reason, corrected_by)
  values (r.school_id, p_record, r.status, p_status, p_reason, (select auth.uid()));
end $$;

-- 9. Read paths
-- Per student for one class and arm in one term. attended = present + late;
-- rate = attended / (present + late + absent). Excused days are not counted against the student.
create or replace function public.attendance_student_summary(p_class uuid, p_arm uuid, p_term uuid)
returns table (student_id uuid, full_name text, present integer, absent integer, late integer, excused integer,
               days_marked integer, attendance_rate numeric)
language plpgsql stable security definer set search_path to '' as $$
declare v_school uuid;
begin
  select c.school_id into v_school from public.classes c where c.id = p_class;
  if v_school is null then raise exception 'Class not found'; end if;
  if not (public.is_school_admin(v_school) or public.is_class_teacher(p_class, p_arm)
          or public.is_subject_teacher(p_class, p_arm)) then
    raise exception 'You do not have access to attendance for this class and arm';
  end if;
  if not exists (select 1 from public.academic_terms t where t.id = p_term and t.school_id = v_school) then
    raise exception 'Term not found for this school';
  end if;

  return query
  select st.id, st.full_name,
    count(*) filter (where r.status = 'present')::int,
    count(*) filter (where r.status = 'absent')::int,
    count(*) filter (where r.status = 'late')::int,
    count(*) filter (where r.status = 'excused')::int,
    count(distinct r.attendance_date)::int,
    round(100.0 * count(*) filter (where r.status in ('present', 'late'))
          / nullif(count(*) filter (where r.status in ('present', 'late', 'absent')), 0), 1)
  from public.attendance_records r
  join public.attendance_days d on d.id = r.attendance_day_id
  join public.students st on st.id = r.student_id
  where r.school_id = v_school and r.class_id = p_class and r.arm_id is not distinct from p_arm and d.term_id = p_term
    and (d.status = 'submitted' or public.is_class_teacher(p_class, p_arm))
  group by st.id, st.full_name
  order by st.full_name;
end $$;

-- Admin only: one row per class and arm for one term, submitted days only
create or replace function public.attendance_school_overview(p_term uuid)
returns table (class_id uuid, class_name text, arm_id uuid, arm_name text,
               days_marked integer, students_recorded integer, attendance_rate numeric)
language plpgsql stable security definer set search_path to '' as $$
declare v_school uuid;
begin
  select t.school_id into v_school from public.academic_terms t where t.id = p_term;
  if v_school is null then raise exception 'Term not found'; end if;
  if not public.is_school_admin(v_school) then raise exception 'Only the school administrator can view the school overview'; end if;

  return query
  select c.id, c.class_name, a.id, a.name,
    count(distinct d.attendance_date)::int, count(distinct r.student_id)::int,
    round(100.0 * count(*) filter (where r.status in ('present', 'late'))
          / nullif(count(*) filter (where r.status in ('present', 'late', 'absent')), 0), 1)
  from public.attendance_records r
  join public.attendance_days d on d.id = r.attendance_day_id
  join public.classes c on c.id = r.class_id
  left join public.class_arms a on a.id = r.arm_id
  where r.school_id = v_school and d.term_id = p_term and d.status = 'submitted'
  group by c.id, c.class_name, a.id, a.name
  order by c.class_name, a.name nulls first;
end $$;

-- A student's own totals for one term (RLS limits this to their submitted records)
create or replace function public.my_attendance_summary(p_term uuid)
returns table (present integer, absent integer, late integer, excused integer, days_marked integer, attendance_rate numeric)
language sql stable security invoker set search_path to '' as $$
  select
    count(*) filter (where r.status = 'present')::int,
    count(*) filter (where r.status = 'absent')::int,
    count(*) filter (where r.status = 'late')::int,
    count(*) filter (where r.status = 'excused')::int,
    count(distinct r.attendance_date)::int,
    round(100.0 * count(*) filter (where r.status in ('present', 'late'))
          / nullif(count(*) filter (where r.status in ('present', 'late', 'absent')), 0), 1)
  from public.attendance_records r
  join public.attendance_days d on d.id = r.attendance_day_id
  where r.student_id = (select auth.uid()) and d.term_id = p_term
$$;

-- Teachers cannot read academic_terms under RLS, so the attendance screen gets the active term here
create or replace function public.current_attendance_term(p_class uuid, p_arm uuid)
returns table (term_id uuid, term_name text, session_name text)
language plpgsql stable security definer set search_path to '' as $$
declare v_school uuid;
begin
  select c.school_id into v_school from public.classes c where c.id = p_class;
  if v_school is null then raise exception 'Class not found'; end if;
  if not (public.is_school_admin(v_school) or public.is_class_teacher(p_class, p_arm)
          or public.is_subject_teacher(p_class, p_arm)) then
    raise exception 'You do not have access to attendance for this class and arm';
  end if;
  return query
  select t.id, t.name, s.name
  from public.academic_terms t
  join public.academic_sessions s on s.id = t.session_id and s.school_id = t.school_id
  where t.school_id = v_school and t.status = 'active' and s.status = 'active'
  limit 1;
end $$;

-- 10. Grants: RPCs are callable by signed-in users only
revoke execute on function public.mark_attendance(uuid, uuid, date, jsonb) from public, anon;
revoke execute on function public.submit_attendance(uuid, uuid, date) from public, anon;
revoke execute on function public.correct_attendance(uuid, text, text) from public, anon;
revoke execute on function public.attendance_student_summary(uuid, uuid, uuid) from public, anon;
revoke execute on function public.attendance_school_overview(uuid) from public, anon;
revoke execute on function public.my_attendance_summary(uuid) from public, anon;
revoke execute on function public.current_attendance_term(uuid, uuid) from public, anon;
revoke execute on function public.is_day_submitted(uuid) from public, anon;

grant execute on function public.mark_attendance(uuid, uuid, date, jsonb) to authenticated;
grant execute on function public.submit_attendance(uuid, uuid, date) to authenticated;
grant execute on function public.correct_attendance(uuid, text, text) to authenticated;
grant execute on function public.attendance_student_summary(uuid, uuid, uuid) to authenticated;
grant execute on function public.attendance_school_overview(uuid) to authenticated;
grant execute on function public.my_attendance_summary(uuid) to authenticated;
grant execute on function public.current_attendance_term(uuid, uuid) to authenticated;
grant execute on function public.is_day_submitted(uuid) to authenticated;
