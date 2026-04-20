-- Phase 6: auto archive classes that ended 30+ days ago

alter table classes
  add column if not exists is_archived boolean not null default false;

alter table classes
  add column if not exists archived_at timestamptz;

create index if not exists idx_classes_is_archived on classes(is_archived);

create or replace function archive_finished_classes(p_reference timestamptz default now())
returns int
language plpgsql
security definer
as $$
declare
  v_archived int := 0;
begin
  with candidates as (
    select c.id
    from classes c
    join lateral (
      select max(cs.class_date) as last_class_date
      from class_sessions cs
      where cs.class_id = c.id
    ) sess on true
    where c.is_archived = false
      and sess.last_class_date is not null
      and sess.last_class_date < ((p_reference at time zone 'utc')::date - interval '30 days')
  )
  update classes c
  set is_archived = true,
      archived_at = coalesce(c.archived_at, p_reference)
  from candidates
  where c.id = candidates.id;

  get diagnostics v_archived = row_count;
  return v_archived;
end;
$$;

grant execute on function archive_finished_classes(timestamptz) to authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if not exists (select 1 from cron.job where jobname = 'archive_finished_classes_daily') then
      perform cron.schedule(
        'archive_finished_classes_daily',
        '15 1 * * *',
        $$select archive_finished_classes();$$
      );
    end if;
  end if;
exception
  when others then
    -- Ignore scheduler setup failures; app-level maintenance still runs.
    null;
end;
$$;
