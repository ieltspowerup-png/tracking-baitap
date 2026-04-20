-- Phase 10: class lifecycle status (active -> done -> archived)

alter table classes
  add column if not exists lifecycle_status text not null default 'active'
  check (lifecycle_status in ('active', 'done', 'archived'));

alter table classes
  add column if not exists archived_at timestamptz;

create index if not exists idx_classes_lifecycle_status on classes(lifecycle_status);

create or replace function refresh_class_lifecycle_statuses(p_reference_date date default current_date)
returns int
language plpgsql
security definer
as $$
declare
  v_affected int := 0;
begin
  -- Archive after 30-day read-only window since last class date.
  update classes c
  set is_archived = true,
      archived_at = coalesce(c.archived_at, now()),
      lifecycle_status = 'archived'
  where exists (
      select 1
      from class_sessions cs
      where cs.class_id = c.id
      group by cs.class_id
      having max(cs.class_date) + interval '30 day' < p_reference_date
    )
    and (c.is_archived = false or c.lifecycle_status <> 'archived');

  get diagnostics v_affected = row_count;

  -- Mark as done after final class date + 1 day, while still in review window.
  update classes c
  set lifecycle_status = 'done',
      is_archived = false
  where c.id in (
      select cs.class_id
      from class_sessions cs
      group by cs.class_id
      having max(cs.class_date) + interval '1 day' <= p_reference_date
         and max(cs.class_date) + interval '30 day' >= p_reference_date
    )
    and (c.lifecycle_status <> 'done' or c.is_archived = true);

  get diagnostics v_affected = v_affected + row_count;

  -- Active for classes not yet ended.
  update classes c
  set lifecycle_status = 'active',
      is_archived = false
  where c.id in (
      select cs.class_id
      from class_sessions cs
      group by cs.class_id
      having max(cs.class_date) + interval '1 day' > p_reference_date
    )
    and c.lifecycle_status <> 'active';

  get diagnostics v_affected = v_affected + row_count;

  return v_affected;
end;
$$;

grant execute on function refresh_class_lifecycle_statuses(date) to authenticated;

create or replace function archive_finished_classes(p_reference timestamptz default now())
returns int
language plpgsql
security definer
as $$
declare
  v_reference_date date := (p_reference at time zone 'UTC')::date;
begin
  return refresh_class_lifecycle_statuses(v_reference_date);
end;
$$;

grant execute on function archive_finished_classes(timestamptz) to authenticated;

-- Student login should only include classes still inside active/done window.
create or replace function student_login(p_student_code text, p_pin text)
returns table (
  student_id uuid,
  student_name text,
  class_id uuid,
  class_name text
)
language sql
security definer
as $$
  select
    s.id as student_id,
    s.full_name as student_name,
    c.id as class_id,
    c.class_name
  from students s
  join class_students cs on cs.student_id = s.id
  join classes c on c.id = cs.class_id
  where s.is_active = true
    and c.is_archived = false
    and c.lifecycle_status in ('active', 'done')
    and s.student_code = p_student_code
    and s.pin_hash = hash_pin(p_pin, s.pin_salt)
  order by c.start_date desc
  limit 1;
$$;
