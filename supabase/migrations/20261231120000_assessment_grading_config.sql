-- Baseline gap fix: production grants USAGE on the private schema to authenticated.
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------
-- Tables (additive; no existing object is changed)
-- ---------------------------------------------------------------
create table public.assessment_configs (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  term_id uuid not null,
  version integer not null check (version >= 1),
  locked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint assessment_configs_school_fk foreign key (school_id) references public.schools(id) on delete cascade,
  constraint assessment_configs_term_fk foreign key (term_id, school_id) references public.academic_terms(id, school_id) on delete cascade,
  constraint assessment_configs_id_school_key unique (id, school_id),
  constraint assessment_configs_version_key unique (school_id, term_id, version)
);

create table public.assessment_components (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  config_id uuid not null,
  code text not null check (code in ('first_test', 'second_test', 'examination')),
  label text not null check (length(btrim(label)) between 1 and 40),
  max_score integer not null check (max_score between 1 and 100),
  sort_order integer not null check (sort_order between 1 and 3),
  constraint assessment_components_config_fk foreign key (config_id, school_id) references public.assessment_configs(id, school_id) on delete cascade,
  constraint assessment_components_code_key unique (config_id, code),
  constraint assessment_components_order_key unique (config_id, sort_order)
);

create table public.grading_configs (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  term_id uuid not null,
  version integer not null check (version >= 1),
  locked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint grading_configs_school_fk foreign key (school_id) references public.schools(id) on delete cascade,
  constraint grading_configs_term_fk foreign key (term_id, school_id) references public.academic_terms(id, school_id) on delete cascade,
  constraint grading_configs_id_school_key unique (id, school_id),
  constraint grading_configs_version_key unique (school_id, term_id, version)
);

create table public.grading_levels (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  config_id uuid not null,
  min_score integer not null check (min_score between 0 and 100),
  max_score integer not null check (max_score between 0 and 100),
  grade text not null check (length(btrim(grade)) between 1 and 10),
  remark text not null check (length(btrim(remark)) between 1 and 60),
  sort_order integer not null check (sort_order >= 1),
  constraint grading_levels_min_max_check check (min_score <= max_score),
  constraint grading_levels_config_fk foreign key (config_id, school_id) references public.grading_configs(id, school_id) on delete cascade,
  constraint grading_levels_order_key unique (config_id, sort_order)
);

-- ---------------------------------------------------------------
-- Immutability guards: snapshots never change; only locking is allowed
-- ---------------------------------------------------------------
create or replace function private.guard_config_row()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.locked_at is not null then
      raise exception 'A locked configuration cannot be deleted' using errcode = '55000';
    end if;
    return old;
  end if;
  -- UPDATE: the only allowed change is locking an unlocked version
  if old.locked_at is null and new.locked_at is not null
     and (to_jsonb(new) - 'locked_at') = (to_jsonb(old) - 'locked_at') then
    return new;
  end if;
  raise exception 'Configuration versions are immutable; save a new version instead' using errcode = '55000';
end;
$$;

create or replace function private.guard_config_child()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_locked timestamptz;
begin
  if tg_op = 'UPDATE' then
    raise exception 'Configuration rows are immutable; save a new version instead' using errcode = '55000';
  end if;
  -- DELETE is only possible while the parent version is unlocked
  execute format('select locked_at from public.%I where id = $1', tg_argv[0]) into v_locked using old.config_id;
  if v_locked is not null then
    raise exception 'A locked configuration cannot be changed' using errcode = '55000';
  end if;
  return old;
end;
$$;

create trigger assessment_configs_guard before update or delete on public.assessment_configs
  for each row execute function private.guard_config_row();
create trigger grading_configs_guard before update or delete on public.grading_configs
  for each row execute function private.guard_config_row();
create trigger assessment_components_guard before update or delete on public.assessment_components
  for each row execute function private.guard_config_child('assessment_configs');
create trigger grading_levels_guard before update or delete on public.grading_levels
  for each row execute function private.guard_config_child('grading_configs');

-- ---------------------------------------------------------------
-- Defaults and helpers
-- ---------------------------------------------------------------
create or replace function private.assessment_default_components()
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_array(
    jsonb_build_object('code', 'first_test', 'max_score', 20),
    jsonb_build_object('code', 'second_test', 'max_score', 20),
    jsonb_build_object('code', 'examination', 'max_score', 60)
  )
$$;

create or replace function private.grading_default_levels()
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_array(
    jsonb_build_object('min_score', 70, 'max_score', 100, 'grade', 'A', 'remark', 'Excellent'),
    jsonb_build_object('min_score', 60, 'max_score', 69, 'grade', 'B', 'remark', 'Very Good'),
    jsonb_build_object('min_score', 50, 'max_score', 59, 'grade', 'C', 'remark', 'Good'),
    jsonb_build_object('min_score', 45, 'max_score', 49, 'grade', 'D', 'remark', 'Fair'),
    jsonb_build_object('min_score', 40, 'max_score', 44, 'grade', 'E', 'remark', 'Pass'),
    jsonb_build_object('min_score', 0, 'max_score', 39, 'grade', 'F', 'remark', 'Fail')
  )
$$;

-- The administrator's school, or null if the caller is not a school account
create or replace function private.admin_school_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.id from public.schools s where s.id = (select auth.uid())
$$;

-- Schools readable by the caller: their own school (admin) or their teaching school (active teacher)
create or replace function private.readable_school_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select s.id from public.schools s where s.id = (select auth.uid())),
    (select t.school_id from public.teachers t where t.id = (select auth.uid()) and t.status = 'active')
  )
$$;

create or replace function private.assert_term_writable(p_term uuid, p_school uuid)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not exists (select 1 from public.academic_terms t where t.id = p_term and t.school_id = p_school) then
    raise exception 'Term not found for this school' using errcode = '42501';
  end if;
  if exists (select 1 from public.assessment_configs c where c.school_id = p_school and c.term_id = p_term and c.locked_at is not null)
     or exists (select 1 from public.grading_configs g where g.school_id = p_school and g.term_id = p_term and g.locked_at is not null) then
    raise exception 'Assessment settings for this term are locked because results exist' using errcode = '55000';
  end if;
end;
$$;

-- ---------------------------------------------------------------
-- Save operations: every save creates a new version; old versions are never edited
-- ---------------------------------------------------------------
create or replace function private.save_assessment_config(p_term uuid, p_components jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid := private.admin_school_id();
  v_config uuid;
  v_version integer;
  v_count integer;
  v_valid integer;
  v_total integer;
  v_scores_ok boolean;
begin
  if v_school is null then
    raise exception 'Only school administrators can change assessment settings' using errcode = '42501';
  end if;
  perform private.assert_term_writable(p_term, v_school);

  if p_components is null or jsonb_typeof(p_components) <> 'array' then
    raise exception 'Assessment components must be a list' using errcode = '22023';
  end if;

  select count(*),
         count(distinct x.code) filter (where x.code in ('first_test', 'second_test', 'examination')),
         coalesce(sum(x.max_score), 0),
         coalesce(bool_and(x.max_score between 1 and 100), false)
    into v_count, v_valid, v_total, v_scores_ok
  from jsonb_to_recordset(p_components) as x(code text, max_score integer);

  if v_count <> 3 or v_valid <> 3 then
    raise exception 'Exactly three assessment components are required: First Test, Second Test and Examination' using errcode = '22023';
  end if;
  if not v_scores_ok then
    raise exception 'Each maximum score must be a whole number from 1 to 100' using errcode = '22023';
  end if;
  if v_total <> 100 then
    raise exception 'The assessment maximum scores must add up to 100 (currently %)', v_total using errcode = '22023';
  end if;

  select coalesce(max(c.version), 0) + 1 into v_version
  from public.assessment_configs c where c.school_id = v_school and c.term_id = p_term;

  insert into public.assessment_configs (school_id, term_id, version)
  values (v_school, p_term, v_version)
  returning id into v_config;

  insert into public.assessment_components (school_id, config_id, code, label, max_score, sort_order)
  select v_school, v_config, d.code, d.label, x.max_score, d.sort_order
  from (values ('first_test', 'First Test', 1), ('second_test', 'Second Test', 2), ('examination', 'Examination', 3))
       as d(code, label, sort_order)
  join jsonb_to_recordset(p_components) as x(code text, max_score integer) on x.code = d.code;

  return v_config;
end;
$$;

create or replace function private.save_grading_config(p_term uuid, p_levels jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid := private.admin_school_id();
  v_config uuid;
  v_version integer;
  lvl record;
  v_prev_max integer := null;
  v_grades text[] := '{}';
begin
  if v_school is null then
    raise exception 'Only school administrators can change grading settings' using errcode = '42501';
  end if;
  perform private.assert_term_writable(p_term, v_school);

  if p_levels is null or jsonb_typeof(p_levels) <> 'array' or jsonb_array_length(p_levels) = 0 then
    raise exception 'At least one grading level is required' using errcode = '22023';
  end if;

  for lvl in
    select x.min_score, x.max_score, btrim(x.grade) as grade, btrim(x.remark) as remark
    from jsonb_to_recordset(p_levels) as x(min_score integer, max_score integer, grade text, remark text)
    order by x.min_score, x.max_score
  loop
    if lvl.min_score is null or lvl.max_score is null then
      raise exception 'Minimum and maximum scores are required for every grade' using errcode = '22023';
    end if;
    if lvl.grade is null or lvl.grade = '' then
      raise exception 'Grade labels cannot be empty' using errcode = '22023';
    end if;
    if lvl.remark is null or lvl.remark = '' then
      raise exception 'Grade remarks cannot be empty (grade %)', lvl.grade using errcode = '22023';
    end if;
    if lvl.min_score < 0 or lvl.max_score > 100 then
      raise exception 'Scores must be between 0 and 100 (grade %)', lvl.grade using errcode = '22023';
    end if;
    if lvl.min_score > lvl.max_score then
      raise exception 'Minimum score cannot exceed maximum score (grade %)', lvl.grade using errcode = '22023';
    end if;
    if lvl.grade = any(v_grades) then
      raise exception 'Grade % is used more than once', lvl.grade using errcode = '22023';
    end if;

    if v_prev_max is null then
      if lvl.min_score <> 0 then
        raise exception 'Grading must start at score 0 (missing range 0 to %)', lvl.min_score - 1 using errcode = '22023';
      end if;
    elsif lvl.min_score <= v_prev_max then
      raise exception 'Grading ranges overlap at score % (grade %)', lvl.min_score, lvl.grade using errcode = '22023';
    elsif lvl.min_score > v_prev_max + 1 then
      raise exception 'Scores % to % have no grade', v_prev_max + 1, lvl.min_score - 1 using errcode = '22023';
    end if;

    v_prev_max := lvl.max_score;
    v_grades := v_grades || lvl.grade;
  end loop;

  if v_prev_max <> 100 then
    raise exception 'Grading must end at score 100 (currently %)', v_prev_max using errcode = '22023';
  end if;

  select coalesce(max(g.version), 0) + 1 into v_version
  from public.grading_configs g where g.school_id = v_school and g.term_id = p_term;

  insert into public.grading_configs (school_id, term_id, version)
  values (v_school, p_term, v_version)
  returning id into v_config;

  insert into public.grading_levels (school_id, config_id, min_score, max_score, grade, remark, sort_order)
  select v_school, v_config, x.min_score, x.max_score, btrim(x.grade), btrim(x.remark),
         row_number() over (order by x.min_score, x.max_score)
  from jsonb_to_recordset(p_levels) as x(min_score integer, max_score integer, grade text, remark text);

  return v_config;
end;
$$;

create or replace function private.ensure_term_config(p_term uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid := private.admin_school_id();
begin
  if v_school is null then
    raise exception 'Only school administrators can open assessment settings' using errcode = '42501';
  end if;
  if not exists (select 1 from public.academic_terms t where t.id = p_term and t.school_id = v_school) then
    raise exception 'Term not found for this school' using errcode = '42501';
  end if;
  if not exists (select 1 from public.assessment_configs c where c.school_id = v_school and c.term_id = p_term) then
    perform private.save_assessment_config(p_term, private.assessment_default_components());
  end if;
  if not exists (select 1 from public.grading_configs g where g.school_id = v_school and g.term_id = p_term) then
    perform private.save_grading_config(p_term, private.grading_default_levels());
  end if;
end;
$$;

create or replace function private.restore_default_grading(p_term uuid)
returns uuid
language sql
security definer
set search_path = ''
as $$
  select private.save_grading_config(p_term, private.grading_default_levels())
$$;

create or replace function private.lock_term_config(p_term uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid := private.admin_school_id();
begin
  if v_school is null then
    raise exception 'Only school administrators can lock assessment settings' using errcode = '42501';
  end if;
  if not exists (select 1 from public.academic_terms t where t.id = p_term and t.school_id = v_school) then
    raise exception 'Term not found for this school' using errcode = '42501';
  end if;
  update public.assessment_configs set locked_at = now()
  where school_id = v_school and term_id = p_term and locked_at is null;
  update public.grading_configs set locked_at = now()
  where school_id = v_school and term_id = p_term and locked_at is null;
end;
$$;

-- Read: the school administrator or an active teacher of that school (never students or other schools)
create or replace function private.get_term_config(p_term uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_school uuid := private.readable_school_id();
  v_assessment jsonb;
  v_grading jsonb;
begin
  if v_school is null then
    raise exception 'Not authorized to view assessment settings' using errcode = '42501';
  end if;
  if not exists (select 1 from public.academic_terms t where t.id = p_term and t.school_id = v_school) then
    raise exception 'Term not found for this school' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'config_id', c.id,
    'version', c.version,
    'locked', c.locked_at is not null,
    'components', (
      select coalesce(jsonb_agg(jsonb_build_object('code', k.code, 'label', k.label, 'max_score', k.max_score) order by k.sort_order), '[]'::jsonb)
      from public.assessment_components k where k.config_id = c.id))
  into v_assessment
  from public.assessment_configs c
  where c.school_id = v_school and c.term_id = p_term
  order by c.version desc limit 1;

  select jsonb_build_object(
    'config_id', g.id,
    'version', g.version,
    'locked', g.locked_at is not null,
    'levels', (
      select coalesce(jsonb_agg(jsonb_build_object('min_score', l.min_score, 'max_score', l.max_score, 'grade', l.grade, 'remark', l.remark) order by l.min_score), '[]'::jsonb)
      from public.grading_levels l where l.config_id = g.id))
  into v_grading
  from public.grading_configs g
  where g.school_id = v_school and g.term_id = p_term
  order by g.version desc limit 1;

  return jsonb_build_object('assessment', v_assessment, 'grading', v_grading);
end;
$$;

-- ---------------------------------------------------------------
-- Public RPC wrappers (same pattern as the academic session functions)
-- ---------------------------------------------------------------
create or replace function public.ensure_term_config(p_term uuid)
returns void language sql set search_path = ''
as $$ select private.ensure_term_config(p_term); $$;

create or replace function public.get_term_config(p_term uuid)
returns jsonb language sql set search_path = ''
as $$ select private.get_term_config(p_term); $$;

create or replace function public.save_assessment_config(p_term uuid, p_components jsonb)
returns uuid language sql set search_path = ''
as $$ select private.save_assessment_config(p_term, p_components); $$;

create or replace function public.save_grading_config(p_term uuid, p_levels jsonb)
returns uuid language sql set search_path = ''
as $$ select private.save_grading_config(p_term, p_levels); $$;

create or replace function public.restore_default_grading(p_term uuid)
returns uuid language sql set search_path = ''
as $$ select private.restore_default_grading(p_term); $$;

create or replace function public.lock_term_config(p_term uuid)
returns void language sql set search_path = ''
as $$ select private.lock_term_config(p_term); $$;

-- ---------------------------------------------------------------
-- RLS: read-only for the school and its active teachers; writes only through the functions
-- ---------------------------------------------------------------
alter table public.assessment_configs enable row level security;
alter table public.assessment_components enable row level security;
alter table public.grading_configs enable row level security;
alter table public.grading_levels enable row level security;

create policy assessment_configs_read on public.assessment_configs for select to authenticated
  using (school_id = (select private.readable_school_id()));
create policy assessment_components_read on public.assessment_components for select to authenticated
  using (school_id = (select private.readable_school_id()));
create policy grading_configs_read on public.grading_configs for select to authenticated
  using (school_id = (select private.readable_school_id()));
create policy grading_levels_read on public.grading_levels for select to authenticated
  using (school_id = (select private.readable_school_id()));

-- ---------------------------------------------------------------
-- Privileges: no direct writes for clients; RPCs only
-- ---------------------------------------------------------------
revoke all on public.assessment_configs, public.assessment_components, public.grading_configs, public.grading_levels from public, anon, authenticated;
grant select on public.assessment_configs, public.assessment_components, public.grading_configs, public.grading_levels to authenticated;
grant all on public.assessment_configs, public.assessment_components, public.grading_configs, public.grading_levels to service_role;

do $$
declare r record;
begin
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'private' and p.proname in ('guard_config_row','guard_config_child','assessment_default_components','grading_default_levels','admin_school_id','readable_school_id','assert_term_writable','save_assessment_config','save_grading_config','ensure_term_config','restore_default_grading','lock_term_config','get_term_config') loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
    execute format('grant execute on function %s to authenticated, service_role', r.sig);
  end loop;
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('ensure_term_config','get_term_config','save_assessment_config','save_grading_config','restore_default_grading','lock_term_config') loop
    execute format('revoke all on function %s from public, anon', r.sig);
    execute format('grant execute on function %s to authenticated, service_role', r.sig);
  end loop;
end $$;
