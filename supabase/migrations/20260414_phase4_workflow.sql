-- Phase 4: class bootstrap + pending submissions + safe template lifecycle helper

alter table submissions
  drop constraint if exists submissions_status_check;

alter table submissions
  add constraint submissions_status_check check (status in ('pending', 'submitted', 'reviewed'));

alter table submissions
  alter column status set default 'pending';

update submissions
set status = 'pending'
where status = 'submitted'
  and coalesce(text_answer, '') = ''
  and coalesce(link_url, '') = ''
  and file_path is null;

create or replace function sync_empty_submissions_for_class(p_class_id uuid)
returns int
language plpgsql
security definer
as $$
declare
  v_inserted int := 0;
  v_claim_role text;
begin
  v_claim_role := coalesce(current_setting('request.jwt.claim.role', true), '');
  if v_claim_role <> 'service_role' then
    if not exists (select 1 from profiles where id = auth.uid() and role = 'admin') then
      raise exception 'Only admin can initialize submissions';
    end if;
  end if;

  insert into submissions (class_session_id, student_id, status)
  select sess.id, cs.student_id, 'pending'
  from class_sessions sess
  join class_students cs on cs.class_id = sess.class_id
  where sess.class_id = p_class_id
    and not exists (
      select 1
      from submissions sub
      where sub.class_session_id = sess.id
        and sub.student_id = cs.student_id
    );

  get diagnostics v_inserted = row_count;
  return v_inserted;
end;
$$;

create or replace function delete_or_archive_template(p_template_id uuid)
returns text
language plpgsql
security definer
as $$
declare
  v_used int;
  v_claim_role text;
begin
  v_claim_role := coalesce(current_setting('request.jwt.claim.role', true), '');
  if v_claim_role <> 'service_role' then
    if not exists (select 1 from profiles where id = auth.uid() and role = 'admin') then
      raise exception 'Only admin can manage templates';
    end if;
  end if;

  select count(*)::int into v_used from classes where template_id = p_template_id;

  if v_used = 0 then
    delete from class_templates where id = p_template_id;
    return 'deleted';
  end if;

  update class_templates
  set is_archived = true
  where id = p_template_id;

  return 'archived';
end;
$$;

create or replace view v_dashboard_class as
select
  c.id as class_id,
  c.class_name,
  count(distinct cs.student_id)::int as total_students,
  count(distinct sess.id)::int as total_sessions,
  (count(distinct cs.student_id) * count(distinct sess.id))::int as total_expected_submissions,
  count(distinct case when sub.status in ('submitted', 'reviewed') then sub.id end)::int as submitted_count,
  ((count(distinct cs.student_id) * count(distinct sess.id)) - count(distinct case when sub.status in ('submitted', 'reviewed') then sub.id end))::int as pending_count,
  count(distinct case when sub.status = 'reviewed' then sub.id end)::int as reviewed_count,
  (count(distinct case when sub.status in ('submitted', 'reviewed') then sub.id end) - count(distinct case when sub.status = 'reviewed' then sub.id end))::int as unreviewed_count,
  case
    when (count(distinct cs.student_id) * count(distinct sess.id)) = 0 then 0
    else round((count(distinct case when sub.status in ('submitted', 'reviewed') then sub.id end)::numeric / (count(distinct cs.student_id) * count(distinct sess.id))::numeric) * 100, 2)
  end as submission_rate,
  case
    when count(distinct case when sub.status in ('submitted', 'reviewed') then sub.id end) = 0 then 0
    else round((count(distinct case when sub.status = 'reviewed' then sub.id end)::numeric / count(distinct case when sub.status in ('submitted', 'reviewed') then sub.id end)::numeric) * 100, 2)
  end as review_rate
from classes c
left join class_students cs on cs.class_id = c.id
left join class_sessions sess on sess.class_id = c.id
left join submissions sub on sub.class_session_id = sess.id and sub.student_id = cs.student_id
group by c.id, c.class_name;

create or replace view v_dashboard_session as
select
  c.id as class_id,
  c.class_name,
  sess.id as class_session_id,
  sess.session_no,
  sess.title,
  count(distinct cs.student_id)::int as expected_submissions,
  count(distinct case when sub.status in ('submitted', 'reviewed') then sub.id end)::int as submitted_count,
  (count(distinct cs.student_id) - count(distinct case when sub.status in ('submitted', 'reviewed') then sub.id end))::int as pending_count,
  count(distinct case when sub.status = 'reviewed' then sub.id end)::int as reviewed_count,
  (count(distinct case when sub.status in ('submitted', 'reviewed') then sub.id end) - count(distinct case when sub.status = 'reviewed' then sub.id end))::int as unreviewed_count,
  case
    when count(distinct cs.student_id) = 0 then 0
    else round((count(distinct case when sub.status in ('submitted', 'reviewed') then sub.id end)::numeric / count(distinct cs.student_id)::numeric) * 100, 2)
  end as submission_rate,
  case
    when count(distinct case when sub.status in ('submitted', 'reviewed') then sub.id end) = 0 then 0
    else round((count(distinct case when sub.status = 'reviewed' then sub.id end)::numeric / count(distinct case when sub.status in ('submitted', 'reviewed') then sub.id end)::numeric) * 100, 2)
  end as review_rate
from class_sessions sess
join classes c on c.id = sess.class_id
left join class_students cs on cs.class_id = c.id
left join submissions sub on sub.class_session_id = sess.id and sub.student_id = cs.student_id
group by c.id, c.class_name, sess.id, sess.session_no, sess.title;

grant execute on function sync_empty_submissions_for_class(uuid) to authenticated;
grant execute on function delete_or_archive_template(uuid) to authenticated;
