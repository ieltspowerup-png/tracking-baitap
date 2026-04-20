-- Phase 3 auth correction: manual student auth sessions + admin student credential helpers
create extension if not exists pgcrypto;

create sequence if not exists student_code_seq start with 1001 increment by 1;

create table if not exists student_auth_sessions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  class_id uuid not null references classes(id) on delete cascade,
  token_hash text not null unique,
  user_agent text,
  ip_address text,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_student_auth_sessions_student on student_auth_sessions(student_id);
create index if not exists idx_student_auth_sessions_expires on student_auth_sessions(expires_at);

create or replace function generate_student_code()
returns text
language plpgsql
as $$
declare
  v_code text;
begin
  loop
    v_code := 'STU' || lpad(nextval('student_code_seq')::text, 4, '0');
    exit when not exists (select 1 from students where student_code = v_code);
  end loop;

  return v_code;
end;
$$;

create or replace function generate_pin(p_length int default 6)
returns text
language plpgsql
as $$
declare
  v_chars text := '0123456789';
  v_pin text := '';
  i int;
begin
  if p_length < 4 then
    p_length := 4;
  end if;

  for i in 1..p_length loop
    v_pin := v_pin || substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1);
  end loop;

  return v_pin;
end;
$$;

create or replace function create_student_admin(p_full_name text)
returns table(student_id uuid, student_code text, pin text)
language plpgsql
security definer
as $$
declare
  v_code text;
  v_pin text;
  v_salt text;
  v_uid uuid;
  v_claim_role text;
begin
  if coalesce(trim(p_full_name), '') = '' then
    raise exception 'full_name is required';
  end if;

  v_claim_role := coalesce(current_setting('request.jwt.claim.role', true), '');
  if v_claim_role <> 'service_role' then
    if not exists (select 1 from profiles where id = auth.uid() and role = 'admin') then
      raise exception 'Only admin can create students';
    end if;
  end if;

  v_code := generate_student_code();
  v_pin := generate_pin(6);
  v_salt := encode(gen_random_bytes(16), 'hex');

  insert into students (full_name, student_code, pin_salt, pin_hash, is_active)
  values (trim(p_full_name), v_code, v_salt, hash_pin(v_pin, v_salt), true)
  returning id into v_uid;

  student_id := v_uid;
  student_code := v_code;
  pin := v_pin;
  return next;
end;
$$;

create or replace function reset_student_pin_admin(p_student_id uuid)
returns table(student_id uuid, pin text)
language plpgsql
security definer
as $$
declare
  v_pin text;
  v_salt text;
  v_claim_role text;
begin
  v_claim_role := coalesce(current_setting('request.jwt.claim.role', true), '');
  if v_claim_role <> 'service_role' then
    if not exists (select 1 from profiles where id = auth.uid() and role = 'admin') then
      raise exception 'Only admin can reset student PIN';
    end if;
  end if;

  v_pin := generate_pin(6);
  v_salt := encode(gen_random_bytes(16), 'hex');

  update students
  set pin_salt = v_salt,
      pin_hash = hash_pin(v_pin, v_salt)
  where id = p_student_id;

  if not found then
    raise exception 'Student not found';
  end if;

  update student_auth_sessions
  set revoked_at = now()
  where student_id = p_student_id
    and revoked_at is null;

  student_id := p_student_id;
  pin := v_pin;
  return next;
end;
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

alter table student_auth_sessions enable row level security;

drop policy if exists student_auth_sessions_admin_all on student_auth_sessions;
create policy student_auth_sessions_admin_all on student_auth_sessions
for all to authenticated
using (is_admin())
with check (is_admin());

grant execute on function generate_student_code() to authenticated;
grant execute on function generate_pin(int) to authenticated;
grant execute on function create_student_admin(text) to authenticated;
grant execute on function reset_student_pin_admin(uuid) to authenticated;
grant execute on function student_login(text, text) to anon, authenticated;
