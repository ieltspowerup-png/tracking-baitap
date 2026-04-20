-- Phase 2: Homework Tracker Supabase schema (MVP)
create extension if not exists pgcrypto;

-- =========================
-- Core tables
-- =========================
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin', 'teacher')),
  full_name text not null,
  created_at timestamptz not null default now()
);

create table if not exists class_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  is_archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists template_sessions (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references class_templates(id) on delete cascade,
  session_no int not null check (session_no > 0),
  title text not null,
  homework_prompt text,
  created_at timestamptz not null default now(),
  unique (template_id, session_no)
);

create table if not exists classes (
  id uuid primary key default gen_random_uuid(),
  class_name text not null,
  template_id uuid not null references class_templates(id),
  teacher_id uuid not null references profiles(id),
  start_date date not null,
  schedule_type text not null check (schedule_type in ('246', '357', '35')),
  deadline_rule_type text not null check (deadline_rule_type in ('days_after', 'fixed_time')),
  deadline_days_after int,
  deadline_fixed_time time,
  created_by uuid not null references profiles(id),
  created_at timestamptz not null default now(),
  check (
    (deadline_rule_type = 'days_after' and deadline_days_after is not null and deadline_days_after >= 0 and deadline_fixed_time is null)
    or
    (deadline_rule_type = 'fixed_time' and deadline_fixed_time is not null and deadline_days_after is null)
  )
);

create table if not exists students (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  student_code text not null unique,
  pin_salt text not null,
  pin_hash text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists class_students (
  class_id uuid not null references classes(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (class_id, student_id)
);

create table if not exists class_sessions (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references classes(id) on delete cascade,
  template_session_id uuid not null references template_sessions(id),
  session_no int not null check (session_no > 0),
  title text not null,
  class_date date not null,
  deadline_at timestamptz not null,
  homework_prompt text,
  created_at timestamptz not null default now(),
  unique (class_id, session_no),
  unique (class_id, class_date)
);

create table if not exists submissions (
  id uuid primary key default gen_random_uuid(),
  class_session_id uuid not null references class_sessions(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  text_answer text,
  link_url text,
  file_path text,
  status text not null default 'submitted' check (status in ('submitted', 'reviewed')),
  teacher_comment text,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  unique (class_session_id, student_id)
);

-- =========================
-- Indexes
-- =========================
create index if not exists idx_profiles_role on profiles(role);
create index if not exists idx_templates_archived on class_templates(is_archived);
create index if not exists idx_template_sessions_template on template_sessions(template_id, session_no);
create index if not exists idx_classes_teacher on classes(teacher_id);
create index if not exists idx_classes_template on classes(template_id);
create index if not exists idx_classes_created_by on classes(created_by);
create index if not exists idx_students_code on students(student_code);
create index if not exists idx_class_students_student on class_students(student_id);
create index if not exists idx_class_sessions_class on class_sessions(class_id, session_no);
create index if not exists idx_class_sessions_date on class_sessions(class_date);
create index if not exists idx_submissions_session on submissions(class_session_id);
create index if not exists idx_submissions_student on submissions(student_id);
create index if not exists idx_submissions_status on submissions(status);

-- =========================
-- Helper functions
-- =========================
create or replace function hash_pin(p_pin text, p_salt text)
returns text
language sql
immutable
as $$
  select encode(digest(p_pin || p_salt, 'sha256'), 'hex');
$$;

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
    and s.student_code = p_student_code
    and s.pin_hash = hash_pin(p_pin, s.pin_salt)
  order by c.start_date desc
  limit 1;
$$;

create or replace function schedule_days(p_schedule_type text)
returns int[]
language sql
immutable
as $$
  select case p_schedule_type
    when '246' then array[1,3,5]
    when '357' then array[2,4,6]
    when '35' then array[2,4]
    else array[]::int[]
  end;
$$;

create or replace function create_class_with_sessions(
  p_class_name text,
  p_template_id uuid,
  p_teacher_id uuid,
  p_start_date date,
  p_schedule_type text,
  p_deadline_rule_type text,
  p_deadline_days_after int default null,
  p_deadline_fixed_time time default null,
  p_created_by uuid default null,
  p_student_ids uuid[] default '{}'
)
returns uuid
language plpgsql
security definer
as $$
declare
  v_class_id uuid;
  v_days int[];
  v_cursor date;
  v_class_date date;
  v_deadline timestamptz;
  v_session record;
  v_claim_role text;
begin
  v_claim_role := coalesce(current_setting('request.jwt.claim.role', true), '');
  if v_claim_role <> 'service_role' then
    if not exists (select 1 from profiles where id = auth.uid() and role = 'admin') then
      raise exception 'Only admin can create class with sessions';
    end if;
  end if;

  if p_schedule_type not in ('246', '357', '35') then
    raise exception 'Invalid schedule_type';
  end if;

  if p_deadline_rule_type not in ('days_after', 'fixed_time') then
    raise exception 'Invalid deadline_rule_type';
  end if;

  insert into classes (
    class_name,
    template_id,
    teacher_id,
    start_date,
    schedule_type,
    deadline_rule_type,
    deadline_days_after,
    deadline_fixed_time,
    created_by
  )
  values (
    p_class_name,
    p_template_id,
    p_teacher_id,
    p_start_date,
    p_schedule_type,
    p_deadline_rule_type,
    case when p_deadline_rule_type = 'days_after' then coalesce(p_deadline_days_after, 0) else null end,
    case when p_deadline_rule_type = 'fixed_time' then p_deadline_fixed_time else null end,
    coalesce(p_created_by, auth.uid())
  )
  returning id into v_class_id;

  v_days := schedule_days(p_schedule_type);
  v_cursor := p_start_date;

  for v_session in
    select id, session_no, title, homework_prompt
    from template_sessions
    where template_id = p_template_id
    order by session_no
  loop
    v_class_date := v_cursor;
    while extract(dow from v_class_date)::int <> all(v_days) loop
      v_class_date := v_class_date + interval '1 day';
    end loop;

    if p_deadline_rule_type = 'days_after' then
      v_deadline := (v_class_date + make_interval(days => coalesce(p_deadline_days_after, 0)))::timestamptz + time '23:59';
    else
      v_deadline := v_class_date::timestamptz + coalesce(p_deadline_fixed_time, time '22:00');
    end if;

    insert into class_sessions (
      class_id,
      template_session_id,
      session_no,
      title,
      class_date,
      deadline_at,
      homework_prompt
    )
    values (
      v_class_id,
      v_session.id,
      v_session.session_no,
      v_session.title,
      v_class_date,
      v_deadline,
      v_session.homework_prompt
    );

    v_cursor := v_class_date + interval '1 day';
  end loop;

  if array_length(p_student_ids, 1) is not null then
    insert into class_students (class_id, student_id)
    select v_class_id, unnest(p_student_ids)
    on conflict (class_id, student_id) do nothing;
  end if;

  return v_class_id;
end;
$$;

-- =========================
-- Template safe delete/archive behavior
-- =========================
create or replace function template_usage_count(p_template_id uuid)
returns int
language sql
stable
as $$
  select count(*)::int from classes where template_id = p_template_id;
$$;

create or replace function delete_template_safe(p_template_id uuid)
returns void
language plpgsql
security definer
as $$
declare
  v_used int;
begin
  select template_usage_count(p_template_id) into v_used;
  if v_used > 0 then
    raise exception 'Template is already used by classes. Archive it instead.';
  end if;

  delete from class_templates where id = p_template_id;
end;
$$;

create or replace function archive_template_safe(p_template_id uuid)
returns void
language sql
security definer
as $$
  update class_templates
  set is_archived = true
  where id = p_template_id;
$$;

create or replace function prevent_used_template_delete()
returns trigger
language plpgsql
as $$
begin
  if exists(select 1 from classes where template_id = old.id) then
    raise exception 'Template is already used by classes. Archive it instead.';
  end if;
  return old;
end;
$$;

drop trigger if exists trg_prevent_used_template_delete on class_templates;
create trigger trg_prevent_used_template_delete
before delete on class_templates
for each row
execute function prevent_used_template_delete();

-- =========================
-- Dashboard views (2 views)
-- =========================
create or replace view v_dashboard_class as
select
  c.id as class_id,
  c.class_name,
  count(distinct cs.student_id)::int as total_students,
  count(distinct sess.id)::int as total_sessions,
  (count(distinct cs.student_id) * count(distinct sess.id))::int as total_expected_submissions,
  count(distinct sub.id)::int as submitted_count,
  ((count(distinct cs.student_id) * count(distinct sess.id)) - count(distinct sub.id))::int as pending_count,
  count(distinct case when sub.status = 'reviewed' then sub.id end)::int as reviewed_count,
  (count(distinct sub.id) - count(distinct case when sub.status = 'reviewed' then sub.id end))::int as unreviewed_count,
  case
    when (count(distinct cs.student_id) * count(distinct sess.id)) = 0 then 0
    else round((count(distinct sub.id)::numeric / (count(distinct cs.student_id) * count(distinct sess.id))::numeric) * 100, 2)
  end as submission_rate,
  case
    when count(distinct sub.id) = 0 then 0
    else round((count(distinct case when sub.status = 'reviewed' then sub.id end)::numeric / count(distinct sub.id)::numeric) * 100, 2)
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
  count(distinct sub.id)::int as submitted_count,
  (count(distinct cs.student_id) - count(distinct sub.id))::int as pending_count,
  count(distinct case when sub.status = 'reviewed' then sub.id end)::int as reviewed_count,
  (count(distinct sub.id) - count(distinct case when sub.status = 'reviewed' then sub.id end))::int as unreviewed_count,
  case
    when count(distinct cs.student_id) = 0 then 0
    else round((count(distinct sub.id)::numeric / count(distinct cs.student_id)::numeric) * 100, 2)
  end as submission_rate,
  case
    when count(distinct sub.id) = 0 then 0
    else round((count(distinct case when sub.status = 'reviewed' then sub.id end)::numeric / count(distinct sub.id)::numeric) * 100, 2)
  end as review_rate
from class_sessions sess
join classes c on c.id = sess.class_id
left join class_students cs on cs.class_id = c.id
left join submissions sub on sub.class_session_id = sess.id and sub.student_id = cs.student_id
group by c.id, c.class_name, sess.id, sess.session_no, sess.title;

-- =========================
-- Storage bucket
-- =========================
insert into storage.buckets (id, name, public)
values ('homework-files', 'homework-files', false)
on conflict (id) do nothing;

-- =========================
-- RLS (admin/teacher scoped)
-- =========================
alter table profiles enable row level security;
alter table class_templates enable row level security;
alter table template_sessions enable row level security;
alter table classes enable row level security;
alter table students enable row level security;
alter table class_students enable row level security;
alter table class_sessions enable row level security;
alter table submissions enable row level security;

create or replace function is_admin()
returns boolean
language sql
stable
as $$
  select exists(select 1 from profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function is_teacher()
returns boolean
language sql
stable
as $$
  select exists(select 1 from profiles where id = auth.uid() and role = 'teacher');
$$;

create or replace function teacher_owns_class(p_class_id uuid)
returns boolean
language sql
stable
as $$
  select exists(select 1 from classes where id = p_class_id and teacher_id = auth.uid());
$$;

-- profiles
drop policy if exists profiles_admin_all on profiles;
create policy profiles_admin_all on profiles
for all to authenticated
using (is_admin())
with check (is_admin());

drop policy if exists profiles_self_read on profiles;
create policy profiles_self_read on profiles
for select to authenticated
using (id = auth.uid());

-- templates
drop policy if exists templates_admin_all on class_templates;
create policy templates_admin_all on class_templates
for all to authenticated
using (is_admin())
with check (is_admin());

drop policy if exists templates_teacher_read on class_templates;
create policy templates_teacher_read on class_templates
for select to authenticated
using (is_teacher());

drop policy if exists template_sessions_admin_all on template_sessions;
create policy template_sessions_admin_all on template_sessions
for all to authenticated
using (is_admin())
with check (is_admin());

drop policy if exists template_sessions_teacher_read on template_sessions;
create policy template_sessions_teacher_read on template_sessions
for select to authenticated
using (is_teacher());

-- classes
drop policy if exists classes_admin_all on classes;
create policy classes_admin_all on classes
for all to authenticated
using (is_admin())
with check (is_admin());

drop policy if exists classes_teacher_read on classes;
create policy classes_teacher_read on classes
for select to authenticated
using (teacher_owns_class(id));

-- students
drop policy if exists students_admin_all on students;
create policy students_admin_all on students
for all to authenticated
using (is_admin())
with check (is_admin());

drop policy if exists students_teacher_read on students;
create policy students_teacher_read on students
for select to authenticated
using (
  exists (
    select 1
    from class_students cs
    join classes c on c.id = cs.class_id
    where cs.student_id = students.id and c.teacher_id = auth.uid()
  )
);

-- class_students
drop policy if exists class_students_admin_all on class_students;
create policy class_students_admin_all on class_students
for all to authenticated
using (is_admin())
with check (is_admin());

drop policy if exists class_students_teacher_read on class_students;
create policy class_students_teacher_read on class_students
for select to authenticated
using (teacher_owns_class(class_id));

-- class_sessions
drop policy if exists class_sessions_admin_all on class_sessions;
create policy class_sessions_admin_all on class_sessions
for all to authenticated
using (is_admin())
with check (is_admin());

drop policy if exists class_sessions_teacher_read on class_sessions;
create policy class_sessions_teacher_read on class_sessions
for select to authenticated
using (teacher_owns_class(class_id));

-- submissions
drop policy if exists submissions_admin_all on submissions;
create policy submissions_admin_all on submissions
for all to authenticated
using (is_admin())
with check (is_admin());

drop policy if exists submissions_teacher_read on submissions;
create policy submissions_teacher_read on submissions
for select to authenticated
using (
  exists (
    select 1
    from class_sessions s
    join classes c on c.id = s.class_id
    where s.id = submissions.class_session_id and c.teacher_id = auth.uid()
  )
);

drop policy if exists submissions_teacher_update on submissions;
create policy submissions_teacher_update on submissions
for update to authenticated
using (
  exists (
    select 1
    from class_sessions s
    join classes c on c.id = s.class_id
    where s.id = submissions.class_session_id and c.teacher_id = auth.uid()
  )
)
with check (
  exists (
    select 1
    from class_sessions s
    join classes c on c.id = s.class_id
    where s.id = submissions.class_session_id and c.teacher_id = auth.uid()
  )
);

grant execute on function student_login(text, text) to anon, authenticated;
grant execute on function create_class_with_sessions(text, uuid, uuid, date, text, text, int, time, uuid, uuid[]) to authenticated;
grant execute on function delete_template_safe(uuid) to authenticated;
grant execute on function archive_template_safe(uuid) to authenticated;
