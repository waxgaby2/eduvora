-- A student's own submitted attendance, grouped by session and term.
-- Returns only the caller's records (auth.uid()), and only submitted days.
create or replace function public.my_attendance_by_term()
returns table (
  session_id uuid, session_name text, term_id uuid, term_name text, term_number smallint,
  present integer, absent integer, late integer, excused integer,
  days_marked integer, attendance_rate numeric
)
language sql stable security definer set search_path to '' as $$
  select s.id, s.name, t.id, t.name, t.term_number,
    count(*) filter (where r.status = 'present')::int,
    count(*) filter (where r.status = 'absent')::int,
    count(*) filter (where r.status = 'late')::int,
    count(*) filter (where r.status = 'excused')::int,
    count(distinct r.attendance_date)::int,
    round(100.0 * count(*) filter (where r.status in ('present', 'late'))
          / nullif(count(*) filter (where r.status in ('present', 'late', 'absent')), 0), 1)
  from public.attendance_records r
  join public.attendance_days d on d.id = r.attendance_day_id and d.status = 'submitted'
  join public.academic_terms t on t.id = d.term_id
  join public.academic_sessions s on s.id = d.session_id
  where r.student_id = (select auth.uid())
  group by s.id, s.name, s.created_at, t.id, t.name, t.term_number
  order by s.created_at desc, t.term_number
$$;

revoke execute on function public.my_attendance_by_term() from public, anon;
grant execute on function public.my_attendance_by_term() to authenticated;
