create table if not exists teacher_password_snapshots (
  teacher_id uuid primary key references profiles(id) on delete cascade,
  latest_password text not null,
  updated_at timestamptz not null default now()
);

alter table teacher_password_snapshots enable row level security;

drop policy if exists teacher_password_snapshots_admin_all on teacher_password_snapshots;
create policy teacher_password_snapshots_admin_all on teacher_password_snapshots
for all to authenticated
using (is_admin())
with check (is_admin());
