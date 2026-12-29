-- HOSTELOS — 0003_rls.sql
-- Deny-by-default RLS: every public table has RLS enabled.
-- Helper functions live in private, are SECURITY DEFINER (owned by the
-- migration owner, set search_path = '') and avoid recursive RLS lookups.

-- ───────────────────────────── RLS helpers ─────────────────────────────
create or replace function private.app_role() returns text
language sql stable security definer set search_path = '' as $$
  select p.role from public.profiles p
   where p.id = auth.uid() and p.status = 'active';
$$;

create or replace function private.is_active_user() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.app_role() is not null;
$$;

create or replace function private.is_super_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.app_role() = 'super_admin';
$$;

create or replace function private.current_student_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select s.id
    from public.students s
    join public.profiles p on p.id = s.profile_id
   where s.profile_id = auth.uid()
     and p.status = 'active'
     and s.status = 'active'
   limit 1;
$$;

create or replace function private.is_student_owner(p_student_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.current_student_id() = p_student_id, false);
$$;

create or replace function private.student_hostel_id(p_student_id uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select s.hostel_id from public.students s
   where s.id = p_student_id and s.status = 'active'
     and s.profile_id = auth.uid()
   limit 1;
$$;

create or replace function private.current_warden_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select w.id
    from public.wardens w
    join public.profiles p on p.id = w.profile_id
   where w.profile_id = auth.uid()
     and p.status = 'active'
     and w.status = 'active'
   limit 1;
$$;

create or replace function private.is_warden_for_hostel(p_hostel_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
      from public.hostel_wardens hw
      join public.wardens w on w.id = hw.warden_id
      join public.profiles p on p.id = w.profile_id
     where w.profile_id = auth.uid()
       and w.status = 'active'
       and p.status = 'active'
       and hw.hostel_id = p_hostel_id
  );
$$;

create or replace function private.is_student_in_hostel(p_hostel_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
      from public.students s
      join public.profiles p on p.id = s.profile_id
     where s.profile_id = auth.uid()
       and s.status = 'active'
       and p.status = 'active'
       and s.hostel_id = p_hostel_id
  );
$$;

revoke all on function private.app_role() from public, anon;
revoke all on function private.is_active_user() from public, anon;
revoke all on function private.is_super_admin() from public, anon;
revoke all on function private.current_student_id() from public, anon;
revoke all on function private.is_student_owner(uuid) from public, anon;
revoke all on function private.student_hostel_id(uuid) from public, anon;
revoke all on function private.current_warden_id() from public, anon;
revoke all on function private.is_warden_for_hostel(uuid) from public, anon;
revoke all on function private.is_student_in_hostel(uuid) from public, anon;

grant usage on schema private to authenticated;
grant execute on function private.app_role() to authenticated;
grant execute on function private.is_active_user() to authenticated;
grant execute on function private.is_super_admin() to authenticated;
grant execute on function private.current_student_id() to authenticated;
grant execute on function private.is_student_owner(uuid) to authenticated;
grant execute on function private.student_hostel_id(uuid) to authenticated;
grant execute on function private.current_warden_id() to authenticated;
grant execute on function private.is_warden_for_hostel(uuid) to authenticated;
grant execute on function private.is_student_in_hostel(uuid) to authenticated;

-- ───────────────────────────── enable RLS everywhere ─────────────────────────────
alter table public.institutions enable row level security;
alter table public.profiles enable row level security;
alter table public.user_preferences enable row level security;
alter table public.system_settings enable row level security;
alter table public.campuses enable row level security;
alter table public.departments enable row level security;
alter table public.institution_holidays enable row level security;
alter table public.hostels enable row level security;
alter table public.hostel_buildings enable row level security;
alter table public.hostel_floors enable row level security;
alter table public.hostel_rooms enable row level security;
alter table public.wardens enable row level security;
alter table public.hostel_wardens enable row level security;
alter table public.students enable row level security;
alter table public.student_guardians enable row level security;
alter table public.exit_requests enable row level security;
alter table public.movement_events enable row level security;
alter table public.correction_requests enable row level security;
alter table public.administrative_audit_logs enable row level security;
alter table public.notifications enable row level security;
alter table public.hostel_announcements enable row level security;
alter table public.visitor_records enable row level security;
alter table public.complaints enable row level security;
alter table public.maintenance_requests enable row level security;

-- ───────────────────────────── table privileges ─────────────────────────────
revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all sequences in schema public from public, anon, authenticated;
grant usage on schema public to anon, authenticated, service_role;

-- All authenticated reads are filtered by RLS below.
grant select on all tables in schema public to authenticated;

-- Column-restricted updates for self-service tables.
grant update (full_name, phone, role, status, email) on public.profiles to authenticated;
grant update (language, warden_mode, large_text, high_contrast, reduced_motion, voice_guidance, audio_feedback, tutorials_seen, updated_at) on public.user_preferences to authenticated;

-- Admin/reference tables: writes are still gated by super-admin RLS policies.
grant insert, update, delete on public.institutions to authenticated;
grant insert, update, delete on public.campuses to authenticated;
grant insert, update, delete on public.departments to authenticated;
grant insert, update, delete on public.institution_holidays to authenticated;
grant insert, update, delete on public.system_settings to authenticated;
grant insert, update, delete on public.hostels to authenticated;
grant insert, update, delete on public.hostel_buildings to authenticated;
grant insert, update, delete on public.hostel_floors to authenticated;
grant insert, update, delete on public.hostel_rooms to authenticated;
grant insert, update, delete on public.wardens to authenticated;
grant insert, update, delete on public.hostel_wardens to authenticated;
grant insert, update, delete on public.students to authenticated;
grant insert, update, delete on public.student_guardians to authenticated;
grant insert, update, delete on public.hostel_announcements to authenticated;
grant insert, update, delete on public.visitor_records to authenticated;
grant insert, update, delete on public.complaints to authenticated;
grant insert, update, delete on public.maintenance_requests to authenticated;

-- Workflow tables are intentionally SELECT-only for authenticated/anon:
-- writes go exclusively through security-definer RPCs.
revoke insert, update, delete on public.exit_requests from authenticated, anon;
revoke insert, update, delete on public.movement_events from authenticated, anon;
revoke insert, update, delete on public.correction_requests from authenticated, anon;
revoke insert, update, delete on public.administrative_audit_logs from authenticated, anon;
revoke insert, update, delete on public.notifications from authenticated, anon;

-- Column-restricted notification read marking (after table-level revoke, which
-- in PostgreSQL also clears earlier column-level update grants).
grant update (read_at) on public.notifications to authenticated;

grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- ───────────────────────────── policies: reference & admin ─────────────────────────────
do $$
declare
  t text;
  ref_tables text[] := array[
    'institutions', 'system_settings', 'campuses', 'departments', 'institution_holidays',
    'hostels', 'hostel_buildings', 'hostel_floors', 'hostel_rooms', 'wardens', 'hostel_wardens'
  ];
begin
  foreach t in array ref_tables loop
    execute format('drop policy if exists %I on public.%I', t || '_select_active', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (private.is_active_user())',
      t || '_select_active', t
    );
    execute format('drop policy if exists %I on public.%I', t || '_admin_write', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (private.is_super_admin()) with check (private.is_super_admin())',
      t || '_admin_write', t
    );
  end loop;
end $$;

-- profiles
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (
    private.is_active_user() and (
      id = auth.uid()
      or private.is_super_admin()
      or exists (
        select 1 from public.students s
        where s.profile_id = profiles.id and private.is_warden_for_hostel(s.hostel_id)
      )
    )
  );
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles
  for update to authenticated
  using (private.is_active_user() and (id = auth.uid() or private.is_super_admin()))
  with check (private.is_active_user() and (id = auth.uid() or private.is_super_admin()));

-- user_preferences (own only, including super admin)
drop policy if exists user_preferences_select on public.user_preferences;
create policy user_preferences_select on public.user_preferences
  for select to authenticated
  using (profile_id = auth.uid() and private.is_active_user());
drop policy if exists user_preferences_update on public.user_preferences;
create policy user_preferences_update on public.user_preferences
  for update to authenticated
  using (profile_id = auth.uid() and private.is_active_user())
  with check (profile_id = auth.uid() and private.is_active_user());

-- students
drop policy if exists students_select on public.students;
create policy students_select on public.students
  for select to authenticated
  using (
    private.is_active_user() and (
      private.is_super_admin()
      or private.is_student_owner(id)
      or private.is_warden_for_hostel(hostel_id)
    )
  );
drop policy if exists students_admin_write on public.students;
create policy students_admin_write on public.students
  for all to authenticated
  using (private.is_super_admin()) with check (private.is_super_admin());

-- student_guardians (own student or super admin; warden none)
drop policy if exists student_guardians_select on public.student_guardians;
create policy student_guardians_select on public.student_guardians
  for select to authenticated
  using (
    private.is_active_user() and (
      private.is_super_admin()
      or exists (
        select 1 from public.students s
        where s.id = student_guardians.student_id
          and s.profile_id = auth.uid() and s.status = 'active'
      )
    )
  );
drop policy if exists student_guardians_admin_write on public.student_guardians;
create policy student_guardians_admin_write on public.student_guardians
  for all to authenticated
  using (private.is_super_admin()) with check (private.is_super_admin());

-- ───────────────────────────── policies: workflow tables ─────────────────────────────
drop policy if exists exit_requests_select on public.exit_requests;
create policy exit_requests_select on public.exit_requests
  for select to authenticated
  using (
    private.is_active_user() and (
      private.is_super_admin()
      or private.is_student_owner(student_id)
      or private.is_warden_for_hostel(hostel_id)
    )
  );

drop policy if exists movement_events_select on public.movement_events;
create policy movement_events_select on public.movement_events
  for select to authenticated
  using (
    private.is_active_user() and (
      private.is_super_admin()
      or private.is_student_owner(student_id)
      or private.is_warden_for_hostel(hostel_id)
    )
  );

drop policy if exists correction_requests_select on public.correction_requests;
create policy correction_requests_select on public.correction_requests
  for select to authenticated
  using (
    private.is_active_user() and (
      private.is_super_admin()
      or exists (
        select 1 from public.exit_requests r
        where r.id = correction_requests.request_id
          and (private.is_student_owner(r.student_id)
               or private.is_warden_for_hostel(r.hostel_id))
      )
    )
  );

drop policy if exists administrative_audit_logs_select on public.administrative_audit_logs;
create policy administrative_audit_logs_select on public.administrative_audit_logs
  for select to authenticated
  using (private.is_super_admin());

-- ───────────────────────────── policies: notifications ─────────────────────────────
drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications
  for select to authenticated
  using (recipient_profile_id = auth.uid() and private.is_active_user());
drop policy if exists notifications_update on public.notifications;
create policy notifications_update on public.notifications
  for update to authenticated
  using (recipient_profile_id = auth.uid() and private.is_active_user())
  with check (recipient_profile_id = auth.uid() and private.is_active_user());

-- ───────────────────────────── policies: announcements & ops ─────────────────────────────
drop policy if exists hostel_announcements_select on public.hostel_announcements;
create policy hostel_announcements_select on public.hostel_announcements
  for select to authenticated
  using (
    private.is_active_user() and (
      hostel_id is null
      or private.is_super_admin()
      or private.is_warden_for_hostel(hostel_id)
      or private.is_student_in_hostel(hostel_id)
    )
  );
drop policy if exists hostel_announcements_insert on public.hostel_announcements;
create policy hostel_announcements_insert on public.hostel_announcements
  for insert to authenticated
  with check (
    private.is_active_user() and (
      private.is_super_admin()
      or (hostel_id is not null and private.is_warden_for_hostel(hostel_id) and created_by = auth.uid())
    )
  );
drop policy if exists hostel_announcements_update on public.hostel_announcements;
create policy hostel_announcements_update on public.hostel_announcements
  for update to authenticated
  using (private.is_super_admin()) with check (private.is_super_admin());
drop policy if exists hostel_announcements_delete on public.hostel_announcements;
create policy hostel_announcements_delete on public.hostel_announcements
  for delete to authenticated using (private.is_super_admin());

drop policy if exists visitor_records_select on public.visitor_records;
create policy visitor_records_select on public.visitor_records
  for select to authenticated
  using (
    private.is_active_user() and (
      private.is_super_admin()
      or private.is_warden_for_hostel(hostel_id)
      or private.is_student_owner(student_id)
    )
  );
drop policy if exists visitor_records_insert on public.visitor_records;
create policy visitor_records_insert on public.visitor_records
  for insert to authenticated
  with check (
    private.is_active_user() and (private.is_super_admin() or private.is_warden_for_hostel(hostel_id))
  );
drop policy if exists visitor_records_update on public.visitor_records;
create policy visitor_records_update on public.visitor_records
  for update to authenticated
  using (private.is_active_user() and (private.is_super_admin() or private.is_warden_for_hostel(hostel_id)))
  with check (private.is_active_user() and (private.is_super_admin() or private.is_warden_for_hostel(hostel_id)));
drop policy if exists visitor_records_delete on public.visitor_records;
create policy visitor_records_delete on public.visitor_records
  for delete to authenticated using (private.is_super_admin());

drop policy if exists complaints_select on public.complaints;
create policy complaints_select on public.complaints
  for select to authenticated
  using (
    private.is_active_user() and (
      private.is_super_admin()
      or private.is_warden_for_hostel(hostel_id)
      or private.is_student_owner(student_id)
    )
  );
drop policy if exists complaints_insert on public.complaints;
create policy complaints_insert on public.complaints
  for insert to authenticated
  with check (
    private.is_active_user() and (
      private.is_super_admin()
      or (private.is_student_owner(student_id)
          and hostel_id = private.student_hostel_id(student_id))
    )
  );
drop policy if exists complaints_update on public.complaints;
create policy complaints_update on public.complaints
  for update to authenticated
  using (private.is_active_user() and (private.is_super_admin() or private.is_warden_for_hostel(hostel_id)))
  with check (private.is_active_user() and (private.is_super_admin() or private.is_warden_for_hostel(hostel_id)));
drop policy if exists complaints_delete on public.complaints;
create policy complaints_delete on public.complaints
  for delete to authenticated using (private.is_super_admin());

drop policy if exists maintenance_requests_select on public.maintenance_requests;
create policy maintenance_requests_select on public.maintenance_requests
  for select to authenticated
  using (
    private.is_active_user() and (
      private.is_super_admin()
      or private.is_warden_for_hostel(hostel_id)
      or raised_by = auth.uid()
    )
  );
drop policy if exists maintenance_requests_insert on public.maintenance_requests;
create policy maintenance_requests_insert on public.maintenance_requests
  for insert to authenticated
  with check (private.is_active_user() and (private.is_super_admin() or raised_by = auth.uid()));
drop policy if exists maintenance_requests_update on public.maintenance_requests;
create policy maintenance_requests_update on public.maintenance_requests
  for update to authenticated
  using (private.is_active_user() and (private.is_super_admin() or private.is_warden_for_hostel(hostel_id)))
  with check (private.is_active_user() and (private.is_super_admin() or private.is_warden_for_hostel(hostel_id)));
drop policy if exists maintenance_requests_delete on public.maintenance_requests;
create policy maintenance_requests_delete on public.maintenance_requests
  for delete to authenticated using (private.is_super_admin());
