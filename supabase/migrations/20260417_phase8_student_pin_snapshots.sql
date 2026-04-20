-- Phase 8: keep current plain PIN for admin operations/export

create table if not exists student_pin_snapshots (
  student_id uuid primary key references students(id) on delete cascade,
  current_pin text not null,
  updated_at timestamptz not null default now()
);

alter table student_pin_snapshots enable row level security;

drop policy if exists student_pin_snapshots_admin_all on student_pin_snapshots;
create policy student_pin_snapshots_admin_all on student_pin_snapshots
for all to authenticated
using (is_admin())
with check (is_admin());

-- keep snapshot in sync when using existing helper functions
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

  insert into student_pin_snapshots (student_id, current_pin, updated_at)
  values (v_uid, v_pin, now())
  on conflict (student_id) do update
  set current_pin = excluded.current_pin,
      updated_at = excluded.updated_at;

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

  update students s
  set pin_salt = v_salt,
      pin_hash = hash_pin(v_pin, v_salt)
  where s.id = p_student_id;

  if not found then
    raise exception 'Student not found';
  end if;

  insert into student_pin_snapshots (student_id, current_pin, updated_at)
  values (p_student_id, v_pin, now())
  on conflict (student_id) do update
  set current_pin = excluded.current_pin,
      updated_at = excluded.updated_at;

  update student_auth_sessions sas
  set revoked_at = now()
  where sas.student_id = p_student_id
    and sas.revoked_at is null;

  student_id := p_student_id;
  pin := v_pin;
  return next;
end;
$$;
