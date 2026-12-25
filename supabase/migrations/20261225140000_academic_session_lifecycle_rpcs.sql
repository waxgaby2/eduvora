-- All academic-session writes go through narrowly scoped RPC functions.
-- The functions are SECURITY DEFINER because direct table writes are revoked.
-- Each function derives tenant ownership from auth.uid() and uses an empty search_path.

drop policy if exists "Schools manage their academic sessions" on public.academic_sessions;
drop policy if exists "Schools manage their academic terms" on public.academic_terms;

create policy "Schools read their academic sessions"
  on public.academic_sessions
  for select
  to authenticated
  using ((select auth.uid()) = school_id);

create policy "Schools read their academic terms"
  on public.academic_terms
  for select
  to authenticated
  using ((select auth.uid()) = school_id);

revoke insert, update, delete, truncate, references, trigger
  on table public.academic_sessions from authenticated;
revoke insert, update, delete, truncate, references, trigger
  on table public.academic_terms from authenticated;
grant select on table public.academic_sessions to authenticated;
grant select on table public.academic_terms to authenticated;

create or replace function public.create_academic_session(
  p_name text,
  p_planned_start_date date default null,
  p_planned_end_date date default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school_id uuid := auth.uid();
  v_session_id uuid;
begin
  if v_school_id is null or not exists (
    select 1 from public.schools s where s.id = v_school_id
  ) then
    raise exception 'Not authorized to manage academic sessions' using errcode = '42501';
  end if;

  insert into public.academic_sessions (
    school_id, name, planned_start_date, planned_end_date
  )
  values (
    v_school_id, btrim(p_name), p_planned_start_date, p_planned_end_date
  )
  returning id into v_session_id;

  insert into public.academic_terms (school_id, session_id, name, term_number)
  values
    (v_school_id, v_session_id, 'First Term', 1),
    (v_school_id, v_session_id, 'Second Term', 2),
    (v_school_id, v_session_id, 'Third Term', 3);

  return v_session_id;
end;
$$;

create or replace function public.update_academic_session(
  p_session_id uuid,
  p_name text,
  p_planned_start_date date,
  p_planned_end_date date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school_id uuid := auth.uid();
begin
  if v_school_id is null then
    raise exception 'Not authorized to manage academic sessions' using errcode = '42501';
  end if;

  perform 1
  from public.academic_sessions s
  where s.id = p_session_id and s.school_id = v_school_id
  for update;

  if not found then
    raise exception 'Academic session not found' using errcode = 'P0002';
  end if;

  if exists (
    select 1 from public.academic_sessions s
    where s.id = p_session_id and s.status = 'completed'
  ) then
    raise exception 'Completed sessions cannot be edited' using errcode = '55000';
  end if;

  if exists (
    select 1
    from public.academic_terms t
    where t.session_id = p_session_id
      and (
        (p_planned_start_date is not null and t.planned_start_date < p_planned_start_date)
        or (p_planned_end_date is not null and t.planned_end_date > p_planned_end_date)
        or (p_planned_end_date is not null and t.planned_start_date > p_planned_end_date)
        or (p_planned_start_date is not null and t.planned_end_date < p_planned_start_date)
      )
  ) then
    raise exception 'Session dates cannot exclude an existing term date' using errcode = '23514';
  end if;

  update public.academic_sessions
  set name = btrim(p_name),
      planned_start_date = p_planned_start_date,
      planned_end_date = p_planned_end_date
  where id = p_session_id and school_id = v_school_id;
end;
$$;

create or replace function public.add_academic_term(
  p_session_id uuid,
  p_name text,
  p_term_number smallint,
  p_planned_start_date date default null,
  p_planned_end_date date default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school_id uuid := auth.uid();
  v_term_id uuid;
  v_session public.academic_sessions%rowtype;
begin
  if v_school_id is null then
    raise exception 'Not authorized to manage academic terms' using errcode = '42501';
  end if;

  select * into v_session
  from public.academic_sessions s
  where s.id = p_session_id and s.school_id = v_school_id
  for update;

  if not found then
    raise exception 'Academic session not found' using errcode = 'P0002';
  end if;
  if v_session.status = 'completed' then
    raise exception 'Terms cannot be added to a completed session' using errcode = '55000';
  end if;
  if p_planned_start_date is not null and v_session.planned_start_date is not null
     and p_planned_start_date < v_session.planned_start_date then
    raise exception 'Term start date is before the session start date' using errcode = '23514';
  end if;
  if p_planned_end_date is not null and v_session.planned_end_date is not null
     and p_planned_end_date > v_session.planned_end_date then
    raise exception 'Term end date is after the session end date' using errcode = '23514';
  end if;
  if p_planned_start_date is not null and v_session.planned_end_date is not null
     and p_planned_start_date > v_session.planned_end_date then
    raise exception 'Term start date is after the session end date' using errcode = '23514';
  end if;
  if p_planned_end_date is not null and v_session.planned_start_date is not null
     and p_planned_end_date < v_session.planned_start_date then
    raise exception 'Term end date is before the session start date' using errcode = '23514';
  end if;

  insert into public.academic_terms (
    school_id, session_id, name, term_number, planned_start_date, planned_end_date
  )
  values (
    v_school_id, p_session_id, btrim(p_name), p_term_number,
    p_planned_start_date, p_planned_end_date
  )
  returning id into v_term_id;

  return v_term_id;
end;
$$;

create or replace function public.update_academic_term(
  p_term_id uuid,
  p_name text,
  p_term_number smallint,
  p_planned_start_date date,
  p_planned_end_date date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school_id uuid := auth.uid();
  v_term public.academic_terms%rowtype;
  v_session public.academic_sessions%rowtype;
  v_session_id uuid;
begin
  if v_school_id is null then
    raise exception 'Not authorized to manage academic terms' using errcode = '42501';
  end if;

  select t.session_id into v_session_id
  from public.academic_terms t
  where t.id = p_term_id and t.school_id = v_school_id;

  if not found then
    raise exception 'Academic term not found' using errcode = 'P0002';
  end if;

  -- Lock the parent first, matching add-term and start-term lock ordering.
  select * into v_session
  from public.academic_sessions s
  where s.id = v_session_id and s.school_id = v_school_id
  for update;

  select * into v_term
  from public.academic_terms t
  where t.id = p_term_id and t.school_id = v_school_id
  for update;

  if not found then
    raise exception 'Academic term not found' using errcode = 'P0002';
  end if;
  if v_term.status <> 'planned' then
    raise exception 'Only planned terms can be edited' using errcode = '55000';
  end if;

  if v_session.status = 'completed' then
    raise exception 'Terms in a completed session cannot be edited' using errcode = '55000';
  end if;
  if p_planned_start_date is not null and v_session.planned_start_date is not null
     and p_planned_start_date < v_session.planned_start_date then
    raise exception 'Term start date is before the session start date' using errcode = '23514';
  end if;
  if p_planned_end_date is not null and v_session.planned_end_date is not null
     and p_planned_end_date > v_session.planned_end_date then
    raise exception 'Term end date is after the session end date' using errcode = '23514';
  end if;
  if p_planned_start_date is not null and v_session.planned_end_date is not null
     and p_planned_start_date > v_session.planned_end_date then
    raise exception 'Term start date is after the session end date' using errcode = '23514';
  end if;
  if p_planned_end_date is not null and v_session.planned_start_date is not null
     and p_planned_end_date < v_session.planned_start_date then
    raise exception 'Term end date is before the session start date' using errcode = '23514';
  end if;

  update public.academic_terms
  set name = btrim(p_name),
      term_number = p_term_number,
      planned_start_date = p_planned_start_date,
      planned_end_date = p_planned_end_date
  where id = p_term_id and school_id = v_school_id;
end;
$$;

create or replace function public.delete_planned_academic_term(p_term_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school_id uuid := auth.uid();
begin
  if v_school_id is null then
    raise exception 'Not authorized to manage academic terms' using errcode = '42501';
  end if;

  delete from public.academic_terms t
  where t.id = p_term_id
    and t.school_id = v_school_id
    and t.status = 'planned'
    and exists (
      select 1 from public.academic_sessions s
      where s.id = t.session_id
        and s.school_id = v_school_id
        and s.status <> 'completed'
    );

  if not found then
    raise exception 'Only planned terms in an uncompleted session can be removed' using errcode = '55000';
  end if;
end;
$$;

create or replace function public.start_academic_session(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school_id uuid := auth.uid();
begin
  if v_school_id is null then
    raise exception 'Not authorized to manage academic sessions' using errcode = '42501';
  end if;

  update public.academic_sessions
  set status = 'active', actual_started_at = pg_catalog.now()
  where id = p_session_id and school_id = v_school_id and status = 'planned';

  if not found then
    raise exception 'Only a planned session belonging to your school can be started' using errcode = '55000';
  end if;
end;
$$;

create or replace function public.complete_academic_session(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school_id uuid := auth.uid();
begin
  if v_school_id is null then
    raise exception 'Not authorized to manage academic sessions' using errcode = '42501';
  end if;

  perform 1
  from public.academic_sessions s
  where s.id = p_session_id and s.school_id = v_school_id
  for update;

  if not found then
    raise exception 'Academic session not found' using errcode = 'P0002';
  end if;
  if exists (
    select 1 from public.academic_terms t
    where t.session_id = p_session_id and t.school_id = v_school_id and t.status = 'active'
  ) then
    raise exception 'End the active term before completing this session' using errcode = '55000';
  end if;

  update public.academic_sessions
  set status = 'completed', actual_ended_at = pg_catalog.now()
  where id = p_session_id and school_id = v_school_id and status = 'active';

  if not found then
    raise exception 'Only an active session can be completed' using errcode = '55000';
  end if;
end;
$$;

create or replace function public.start_academic_term(p_term_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school_id uuid := auth.uid();
  v_session_id uuid;
  v_session_status text;
begin
  if v_school_id is null then
    raise exception 'Not authorized to manage academic terms' using errcode = '42501';
  end if;

  select t.session_id into v_session_id
  from public.academic_terms t
  where t.id = p_term_id and t.school_id = v_school_id;

  if not found then
    raise exception 'Academic term not found' using errcode = 'P0002';
  end if;

  select s.status into v_session_status
  from public.academic_sessions s
  where s.id = v_session_id and s.school_id = v_school_id
  for update;

  if v_session_status is distinct from 'active' then
    raise exception 'The parent session must be active before a term can start' using errcode = '55000';
  end if;

  update public.academic_terms
  set status = 'active', actual_started_at = pg_catalog.now()
  where id = p_term_id and school_id = v_school_id and status = 'planned';

  if not found then
    raise exception 'Only a planned term can be started' using errcode = '55000';
  end if;
end;
$$;

create or replace function public.end_academic_term(p_term_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school_id uuid := auth.uid();
begin
  if v_school_id is null then
    raise exception 'Not authorized to manage academic terms' using errcode = '42501';
  end if;

  update public.academic_terms
  set status = 'completed', actual_ended_at = pg_catalog.now()
  where id = p_term_id and school_id = v_school_id and status = 'active';

  if not found then
    raise exception 'Only an active term belonging to your school can be ended' using errcode = '55000';
  end if;
end;
$$;

-- New functions inherit PUBLIC EXECUTE by default; remove it explicitly.
revoke all on function public.create_academic_session(text, date, date) from public, anon;
revoke all on function public.update_academic_session(uuid, text, date, date) from public, anon;
revoke all on function public.add_academic_term(uuid, text, smallint, date, date) from public, anon;
revoke all on function public.update_academic_term(uuid, text, smallint, date, date) from public, anon;
revoke all on function public.delete_planned_academic_term(uuid) from public, anon;
revoke all on function public.start_academic_session(uuid) from public, anon;
revoke all on function public.complete_academic_session(uuid) from public, anon;
revoke all on function public.start_academic_term(uuid) from public, anon;
revoke all on function public.end_academic_term(uuid) from public, anon;

grant execute on function public.create_academic_session(text, date, date) to authenticated;
grant execute on function public.update_academic_session(uuid, text, date, date) to authenticated;
grant execute on function public.add_academic_term(uuid, text, smallint, date, date) to authenticated;
grant execute on function public.update_academic_term(uuid, text, smallint, date, date) to authenticated;
grant execute on function public.delete_planned_academic_term(uuid) to authenticated;
grant execute on function public.start_academic_session(uuid) to authenticated;
grant execute on function public.complete_academic_session(uuid) to authenticated;
grant execute on function public.start_academic_term(uuid) to authenticated;
grant execute on function public.end_academic_term(uuid) to authenticated;
