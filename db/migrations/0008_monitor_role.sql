-- HOSTELOS — 0008_monitor_role.sql
-- Adds the read-only "monitor" (semi-admin) role: cross-hostel oversight of
-- people, movements, audits, incidents and announcements, with no write powers.
-- All writes remain gated by super-admin RLS policies and SECURITY DEFINER RPC
-- actor checks, so no write policy is added here.

-- ───────────────────────────── 1. role check ─────────────────────────────
do $$
declare
  v_name text;
begin
  for v_name in
    select con.conname
      from pg_constraint con
      join pg_class rel on rel.oid = con.conrelid
      join pg_namespace nsp on nsp.oid = rel.relnamespace
     where nsp.nspname = 'public'
       and rel.relname = 'profiles'
       and con.contype = 'c'
       and pg_get_constraintdef(con.oid) ilike '%super_admin%'
  loop
    execute format('alter table public.profiles drop constraint %I', v_name);
  end loop;
  alter table public.profiles
    add constraint profiles_role_check
    check (role in ('super_admin', 'warden', 'student', 'monitor'));
end $$;

-- ───────────────────────────── 2. helper ─────────────────────────────
create or replace function private.is_monitor() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.app_role() = 'monitor';
$$;
revoke all on function private.is_monitor() from public, anon;
grant execute on function private.is_monitor() to authenticated;

-- ───────────────────────────── 3. read policies ─────────────────────────────
-- profiles
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (
    private.is_active_user() and (
      id = auth.uid()
      or private.is_super_admin()
      or private.is_monitor()
      or exists (
        select 1 from public.students s
        where s.profile_id = profiles.id and private.is_warden_for_hostel(s.hostel_id)
      )
    )
  );

-- students
drop policy if exists students_select on public.students;
create policy students_select on public.students
  for select to authenticated
  using (
    private.is_active_user() and (
      private.is_super_admin()
      or private.is_monitor()
      or private.is_student_owner(id)
      or private.is_warden_for_hostel(hostel_id)
    )
  );

-- student_guardians
drop policy if exists student_guardians_select on public.student_guardians;
create policy student_guardians_select on public.student_guardians
  for select to authenticated
  using (
    private.is_active_user() and (
      private.is_super_admin()
      or private.is_monitor()
      or exists (
        select 1 from public.students s
        where s.id = student_guardians.student_id
          and s.profile_id = auth.uid() and s.status = 'active'
      )
    )
  );

-- exit_requests
drop policy if exists exit_requests_select on public.exit_requests;
create policy exit_requests_select on public.exit_requests
  for select to authenticated
  using (
    private.is_active_user() and (
      private.is_super_admin()
      or private.is_monitor()
      or private.is_student_owner(student_id)
      or private.is_warden_for_hostel(hostel_id)
    )
  );

-- movement_events
drop policy if exists movement_events_select on public.movement_events;
create policy movement_events_select on public.movement_events
  for select to authenticated
  using (
    private.is_active_user() and (
      private.is_super_admin()
      or private.is_monitor()
      or private.is_student_owner(student_id)
      or private.is_warden_for_hostel(hostel_id)
    )
  );

-- correction_requests
drop policy if exists correction_requests_select on public.correction_requests;
create policy correction_requests_select on public.correction_requests
  for select to authenticated
  using (
    private.is_active_user() and (
      private.is_super_admin()
      or private.is_monitor()
      or exists (
        select 1 from public.exit_requests r
        where r.id = correction_requests.request_id
          and (private.is_student_owner(r.student_id)
               or private.is_warden_for_hostel(r.hostel_id))
      )
    )
  );

-- administrative_audit_logs
drop policy if exists administrative_audit_logs_select on public.administrative_audit_logs;
create policy administrative_audit_logs_select on public.administrative_audit_logs
  for select to authenticated
  using (private.is_super_admin() or private.is_monitor());

-- hostel_announcements
drop policy if exists hostel_announcements_select on public.hostel_announcements;
create policy hostel_announcements_select on public.hostel_announcements
  for select to authenticated
  using (
    private.is_active_user() and (
      hostel_id is null
      or private.is_super_admin()
      or private.is_monitor()
      or private.is_warden_for_hostel(hostel_id)
      or private.is_student_in_hostel(hostel_id)
    )
  );

-- visitor_records
drop policy if exists visitor_records_select on public.visitor_records;
create policy visitor_records_select on public.visitor_records
  for select to authenticated
  using (
    private.is_active_user() and (
      private.is_super_admin()
      or private.is_monitor()
      or private.is_warden_for_hostel(hostel_id)
      or private.is_student_owner(student_id)
    )
  );

-- complaints
drop policy if exists complaints_select on public.complaints;
create policy complaints_select on public.complaints
  for select to authenticated
  using (
    private.is_active_user() and (
      private.is_super_admin()
      or private.is_monitor()
      or private.is_warden_for_hostel(hostel_id)
      or private.is_student_owner(student_id)
    )
  );

-- maintenance_requests
drop policy if exists maintenance_requests_select on public.maintenance_requests;
create policy maintenance_requests_select on public.maintenance_requests
  for select to authenticated
  using (
    private.is_active_user() and (
      private.is_super_admin()
      or private.is_monitor()
      or private.is_warden_for_hostel(hostel_id)
      or raised_by = auth.uid()
    )
  );

-- emergency_events
drop policy if exists emergency_events_select on public.emergency_events;
create policy emergency_events_select on public.emergency_events
  for select to authenticated
  using (
    private.is_active_user() and (
      private.is_super_admin()
      or private.is_monitor()
      or private.is_student_owner(student_id)
      or private.is_warden_for_hostel(hostel_id)
    )
  );
