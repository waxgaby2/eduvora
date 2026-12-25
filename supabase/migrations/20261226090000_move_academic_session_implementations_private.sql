-- Keep privileged implementations outside PostgREST's exposed API schemas.
-- Public RPC functions are SECURITY INVOKER wrappers; the private implementations
-- retain tenant checks and run with their owner's privileges.

create schema if not exists private;
revoke all on schema private from public, anon;
revoke create on schema private from authenticated;
grant usage on schema private to authenticated;

alter function public.create_academic_session(text, date, date) set schema private;
alter function public.update_academic_session(uuid, text, date, date) set schema private;
alter function public.add_academic_term(uuid, text, smallint, date, date) set schema private;
alter function public.update_academic_term(uuid, text, smallint, date, date) set schema private;
alter function public.delete_planned_academic_term(uuid) set schema private;
alter function public.start_academic_session(uuid) set schema private;
alter function public.complete_academic_session(uuid) set schema private;
alter function public.start_academic_term(uuid) set schema private;
alter function public.end_academic_term(uuid) set schema private;

-- Private implementations are callable only by authenticated callers through
-- the controlled public wrappers. The schema itself is not exposed by PostgREST.
revoke all on function private.create_academic_session(text, date, date) from public, anon;
revoke all on function private.update_academic_session(uuid, text, date, date) from public, anon;
revoke all on function private.add_academic_term(uuid, text, smallint, date, date) from public, anon;
revoke all on function private.update_academic_term(uuid, text, smallint, date, date) from public, anon;
revoke all on function private.delete_planned_academic_term(uuid) from public, anon;
revoke all on function private.start_academic_session(uuid) from public, anon;
revoke all on function private.complete_academic_session(uuid) from public, anon;
revoke all on function private.start_academic_term(uuid) from public, anon;
revoke all on function private.end_academic_term(uuid) from public, anon;

grant execute on function private.create_academic_session(text, date, date) to authenticated;
grant execute on function private.update_academic_session(uuid, text, date, date) to authenticated;
grant execute on function private.add_academic_term(uuid, text, smallint, date, date) to authenticated;
grant execute on function private.update_academic_term(uuid, text, smallint, date, date) to authenticated;
grant execute on function private.delete_planned_academic_term(uuid) to authenticated;
grant execute on function private.start_academic_session(uuid) to authenticated;
grant execute on function private.complete_academic_session(uuid) to authenticated;
grant execute on function private.start_academic_term(uuid) to authenticated;
grant execute on function private.end_academic_term(uuid) to authenticated;

create or replace function public.create_academic_session(
  p_name text,
  p_planned_start_date date default null,
  p_planned_end_date date default null
)
returns uuid language sql security invoker set search_path = ''
as $$ select private.create_academic_session(p_name, p_planned_start_date, p_planned_end_date); $$;

create or replace function public.update_academic_session(
  p_session_id uuid, p_name text, p_planned_start_date date, p_planned_end_date date
)
returns void language sql security invoker set search_path = ''
as $$ select private.update_academic_session(p_session_id, p_name, p_planned_start_date, p_planned_end_date); $$;

create or replace function public.add_academic_term(
  p_session_id uuid, p_name text, p_term_number smallint,
  p_planned_start_date date default null, p_planned_end_date date default null
)
returns uuid language sql security invoker set search_path = ''
as $$ select private.add_academic_term(p_session_id, p_name, p_term_number, p_planned_start_date, p_planned_end_date); $$;

create or replace function public.update_academic_term(
  p_term_id uuid, p_name text, p_term_number smallint,
  p_planned_start_date date, p_planned_end_date date
)
returns void language sql security invoker set search_path = ''
as $$ select private.update_academic_term(p_term_id, p_name, p_term_number, p_planned_start_date, p_planned_end_date); $$;

create or replace function public.delete_planned_academic_term(p_term_id uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.delete_planned_academic_term(p_term_id); $$;

create or replace function public.start_academic_session(p_session_id uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.start_academic_session(p_session_id); $$;

create or replace function public.complete_academic_session(p_session_id uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.complete_academic_session(p_session_id); $$;

create or replace function public.start_academic_term(p_term_id uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.start_academic_term(p_term_id); $$;

create or replace function public.end_academic_term(p_term_id uuid)
returns void language sql security invoker set search_path = ''
as $$ select private.end_academic_term(p_term_id); $$;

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
