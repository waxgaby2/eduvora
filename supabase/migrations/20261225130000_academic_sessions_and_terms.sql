-- Academic session and term foundation.
-- Student enrolments are intentionally excluded from this migration.

create table public.academic_sessions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  name text not null,
  planned_start_date date,
  planned_end_date date,
  actual_started_at timestamptz,
  actual_ended_at timestamptz,
  status text not null default 'planned',
  created_at timestamptz not null default now(),
  constraint academic_sessions_name_not_blank
    check (char_length(btrim(name)) between 4 and 30),
  constraint academic_sessions_status_valid
    check (status in ('planned', 'active', 'completed')),
  constraint academic_sessions_planned_dates_valid
    check (planned_start_date is null or planned_end_date is null or planned_end_date >= planned_start_date),
  constraint academic_sessions_actual_dates_valid
    check (actual_ended_at is null or actual_started_at is not null and actual_ended_at >= actual_started_at),
  constraint academic_sessions_status_timestamps_valid
    check (
      (status = 'planned' and actual_started_at is null and actual_ended_at is null)
      or (status = 'active' and actual_started_at is not null and actual_ended_at is null)
      or (status = 'completed' and actual_started_at is not null and actual_ended_at is not null)
    ),
  constraint academic_sessions_id_school_unique unique (id, school_id)
);

create unique index academic_sessions_school_name_unique
  on public.academic_sessions (school_id, lower(btrim(name)));

create unique index academic_sessions_one_active_per_school
  on public.academic_sessions (school_id)
  where status = 'active';

create index academic_sessions_school_created_idx
  on public.academic_sessions (school_id, created_at desc);

create table public.academic_terms (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  session_id uuid not null,
  name text not null,
  term_number smallint not null,
  planned_start_date date,
  planned_end_date date,
  actual_started_at timestamptz,
  actual_ended_at timestamptz,
  status text not null default 'planned',
  created_at timestamptz not null default now(),
  constraint academic_terms_session_school_fk
    foreign key (session_id, school_id)
    references public.academic_sessions (id, school_id)
    on delete restrict,
  constraint academic_terms_name_not_blank
    check (char_length(btrim(name)) between 1 and 40),
  constraint academic_terms_number_positive
    check (term_number > 0),
  constraint academic_terms_status_valid
    check (status in ('planned', 'active', 'completed')),
  constraint academic_terms_planned_dates_valid
    check (planned_start_date is null or planned_end_date is null or planned_end_date >= planned_start_date),
  constraint academic_terms_actual_dates_valid
    check (actual_ended_at is null or actual_started_at is not null and actual_ended_at >= actual_started_at),
  constraint academic_terms_status_timestamps_valid
    check (
      (status = 'planned' and actual_started_at is null and actual_ended_at is null)
      or (status = 'active' and actual_started_at is not null and actual_ended_at is null)
      or (status = 'completed' and actual_started_at is not null and actual_ended_at is not null)
    ),
  constraint academic_terms_session_number_unique unique (session_id, term_number)
);

create unique index academic_terms_session_name_unique
  on public.academic_terms (session_id, lower(btrim(name)));

create unique index academic_terms_one_active_per_session
  on public.academic_terms (session_id)
  where status = 'active';

create index academic_terms_school_session_idx
  on public.academic_terms (school_id, session_id, term_number);

-- Public-schema tables must be protected independently of whether the Data API
-- exposes them. Only the owning school account may manage these records here.
alter table public.academic_sessions enable row level security;
alter table public.academic_terms enable row level security;

revoke all on table public.academic_sessions from public, anon, authenticated;
revoke all on table public.academic_terms from public, anon, authenticated;

grant select, insert, update, delete on table public.academic_sessions to authenticated;
grant select, insert, update, delete on table public.academic_terms to authenticated;

create policy "Schools manage their academic sessions"
  on public.academic_sessions
  for all
  to authenticated
  using ((select auth.uid()) = school_id)
  with check ((select auth.uid()) = school_id);

create policy "Schools manage their academic terms"
  on public.academic_terms
  for all
  to authenticated
  using ((select auth.uid()) = school_id)
  with check ((select auth.uid()) = school_id);
