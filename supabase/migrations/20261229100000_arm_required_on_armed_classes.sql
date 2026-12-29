-- Assignments on a class that has active arms must name one of those arms.
-- Existing rows are only re-checked when their class or arm changes, so legacy
-- null-arm rows stay readable until an admin sets their arm.

create or replace function public.guard_arm_required()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
  -- class_teachers: ended rows are history and are not scoped
  if tg_table_name = 'class_teachers' and (to_jsonb(new) ->> 'ended_at') is not null then
    return new;
  end if;

  if tg_op = 'UPDATE'
     and new.arm_id is not distinct from old.arm_id
     and new.class_id is not distinct from old.class_id then
    return new;
  end if;

  if new.arm_id is null then
    if exists (select 1 from public.class_arms a where a.class_id = new.class_id and a.is_active) then
      raise exception 'Choose an arm for this class';
    end if;
  else
    if not exists (select 1 from public.class_arms a where a.id = new.arm_id and a.class_id = new.class_id and a.is_active) then
      raise exception 'That arm is not active for this class';
    end if;
  end if;

  return new;
end $$;

create trigger teacher_assignments_arm_required
  before insert or update on public.teacher_assignments
  for each row execute function public.guard_arm_required();

create trigger class_teachers_arm_required
  before insert or update on public.class_teachers
  for each row execute function public.guard_arm_required();
