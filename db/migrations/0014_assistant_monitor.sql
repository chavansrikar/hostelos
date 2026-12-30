-- HOSTELOS — 0014_assistant_monitor.sql
-- Assistant monitor (semi-admin) role: owner-only creation/status toggling;
-- the monitor can create hostels, assign/generate wardens and manage hostel
-- support staff. Existing admin_* RPCs are left intact for owner-only flows;
-- manager_* mirror the hostel/warden operations with a manager actor check.

-- ───────────────────────────── 1. manager helpers ─────────────────────────────
create or replace function private.is_hostel_manager() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.app_role() in ('super_admin', 'monitor');
$$;

create or replace function private.require_hostel_manager() returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
begin
  v_actor := private.require_actor();
  if v_actor.role not in ('super_admin', 'monitor') then
    raise exception 'FORBIDDEN: only the owner or an assistant monitor can perform this action';
  end if;
  return v_actor;
end;
$$;

revoke all on function private.is_hostel_manager() from public, anon;
revoke all on function private.require_hostel_manager() from public, anon, authenticated;
grant execute on function private.is_hostel_manager() to authenticated;

-- ───────────────────────────── 2. staff table ─────────────────────────────
create table if not exists public.staff_members (
  id uuid primary key default gen_random_uuid(),
  hostel_id uuid not null references public.hostels(id) on delete cascade,
  full_name text not null,
  role text not null,
  employee_id text not null,
  phone text not null default '',
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint staff_members_full_name_check check (char_length(full_name) between 2 and 100),
  constraint staff_members_role_check check (role in ('assistant_warden', 'caretaker', 'cook', 'security', 'housekeeping', 'maintenance', 'office')),
  constraint staff_members_employee_id_check check (char_length(employee_id) between 1 and 40),
  constraint staff_members_phone_check check (char_length(phone) <= 30),
  constraint staff_members_status_check check (status in ('active', 'inactive')),
  constraint staff_members_employee_id_unique unique (employee_id)
);

create index if not exists staff_members_hostel_idx
  on public.staff_members (hostel_id, status);

alter table public.staff_members enable row level security;
revoke all on public.staff_members from public, anon, authenticated;
grant select on public.staff_members to authenticated;

drop policy if exists staff_members_select on public.staff_members;
create policy staff_members_select on public.staff_members
  for select to authenticated
  using (private.is_active_user() and private.is_hostel_manager());

drop trigger if exists set_updated_at on public.staff_members;
create trigger set_updated_at before update on public.staff_members
  for each row execute function private.set_updated_at();

drop trigger if exists apply_client_id on public.staff_members;
create trigger apply_client_id before insert on public.staff_members
  for each row execute function private.apply_client_id();

-- ───────────────────────────── 3. owner-only monitor management ─────────────────────────────
create or replace function public.admin_create_monitor(
  p_full_name text,
  p_email text,
  p_phone text default '',
  p_profile_id uuid default null
) returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_name text := btrim(coalesce(p_full_name, ''));
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_phone text := btrim(coalesce(p_phone, ''));
  v_id uuid;
  v_profile public.profiles;
begin
  v_actor := private.require_super_admin();
  if char_length(v_name) < 2 or char_length(v_name) > 100 then raise exception 'VALIDATION: full_name'; end if;
  if char_length(v_email) < 3 or char_length(v_email) > 200 or position('@' in v_email) <= 1 then raise exception 'VALIDATION: email'; end if;
  if char_length(v_phone) > 30 then raise exception 'VALIDATION: phone'; end if;
  if exists (select 1 from public.profiles where lower(email) = v_email) then raise exception 'VALIDATION: email'; end if;

  if p_profile_id is null then
    v_id := gen_random_uuid();
  else
    if exists (select 1 from public.profiles where id = p_profile_id) then
      raise exception 'VALIDATION: profile_id';
    end if;
    v_id := p_profile_id;
  end if;

  insert into public.profiles (id, role, full_name, email, phone, status)
  values (v_id, 'monitor', v_name, v_email, v_phone, 'active')
  returning * into v_profile;

  insert into public.user_preferences (profile_id) values (v_id)
  on conflict (profile_id) do nothing;

  perform private.write_audit(
    v_actor.id, 'monitor.create', 'profile', v_profile.id::text,
    format('Assistant monitor created: %s (%s)', v_name, v_email),
    jsonb_build_object('email', v_email, 'profileId', v_profile.id)
  );
  return v_profile;
end;
$$;

create or replace function public.admin_set_monitor_status(
  p_profile_id uuid,
  p_status text
) returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_profile public.profiles;
  v_status text := lower(btrim(coalesce(p_status, '')));
begin
  v_actor := private.require_super_admin();
  if v_status not in ('active', 'inactive') then raise exception 'VALIDATION: status'; end if;
  select * into v_profile from public.profiles where id = p_profile_id and role = 'monitor' for update;
  if not found then raise exception 'NOT_FOUND: assistant monitor not found'; end if;
  update public.profiles set status = v_status where id = v_profile.id returning * into v_profile;
  perform private.write_audit(
    v_actor.id, 'monitor.status', 'profile', v_profile.id::text,
    format('Assistant monitor %s: %s', case when v_status = 'active' then 'activated' else 'deactivated' end, v_profile.full_name),
    jsonb_build_object('status', v_status)
  );
  return v_profile;
end;
$$;

-- ───────────────────────────── 4. manager hostel RPCs ─────────────────────────────
create or replace function public.manager_create_hostel(
  p_campus_id uuid,
  p_name text,
  p_code text,
  p_hostel_type text default null,
  p_capacity integer default 0,
  p_address text default '',
  p_type text default null
) returns public.hostels
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_name text := btrim(coalesce(p_name, ''));
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_type text := coalesce(nullif(btrim(coalesce(p_hostel_type, '')), ''), btrim(coalesce(p_type, '')));
  v_address text := btrim(coalesce(p_address, ''));
  v_hostel public.hostels;
begin
  v_actor := private.require_hostel_manager();
  if char_length(v_name) < 2 or char_length(v_name) > 100 then raise exception 'VALIDATION: name'; end if;
  if v_code !~ '^[A-Z0-9-]{2,12}$' then raise exception 'VALIDATION: code'; end if;
  if v_type not in ('boys', 'girls', 'pg', 'staff') then raise exception 'VALIDATION: hostel_type'; end if;
  if p_capacity is null or p_capacity < 1 or p_capacity > 5000 then raise exception 'VALIDATION: capacity'; end if;
  if char_length(v_address) > 200 then raise exception 'VALIDATION: address'; end if;
  if not exists (select 1 from public.campuses where id = p_campus_id) then raise exception 'VALIDATION: campus_id'; end if;
  if exists (select 1 from public.hostels where lower(code) = lower(v_code)) then raise exception 'VALIDATION: code'; end if;

  insert into public.hostels (campus_id, name, code, hostel_type, capacity, address, status)
  values (p_campus_id, v_name, v_code, v_type, p_capacity, v_address, 'active')
  returning * into v_hostel;

  perform private.write_audit(
    v_actor.id, 'hostel.create', 'hostel', v_hostel.id::text,
    format('Hostel created: %s (%s)', v_hostel.name, v_hostel.code),
    jsonb_build_object('capacity', v_hostel.capacity, 'type', v_hostel.hostel_type)
  );
  return v_hostel;
end;
$$;

create or replace function public.manager_update_hostel(
  p_hostel_id uuid,
  p_name text default null,
  p_code text default null,
  p_hostel_type text default null,
  p_capacity integer default null,
  p_address text default null,
  p_status text default null,
  p_type text default null,
  p_latitude double precision default null,
  p_longitude double precision default null,
  p_geofence_radius_m integer default null,
  p_accuracy_threshold_m integer default null,
  p_freshness_threshold_s integer default null,
  p_manual_verification_policy text default null,
  p_clear_geofence boolean default false
) returns public.hostels
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_hostel public.hostels;
  v_name text;
  v_code text;
  v_type text := coalesce(nullif(btrim(coalesce(p_hostel_type, '')), ''), nullif(btrim(coalesce(p_type, '')), ''));
  v_address text;
  v_fields text[] := '{}';
begin
  v_actor := private.require_hostel_manager();
  select * into v_hostel from public.hostels where id = p_hostel_id for update;
  if not found then raise exception 'NOT_FOUND: hostel not found'; end if;

  if p_name is not null then
    v_name := btrim(p_name);
    if char_length(v_name) < 2 or char_length(v_name) > 100 then raise exception 'VALIDATION: name'; end if;
    v_fields := array_append(v_fields, 'name');
  end if;
  if p_code is not null then
    v_code := upper(btrim(p_code));
    if v_code !~ '^[A-Z0-9-]{2,12}$' then raise exception 'VALIDATION: code'; end if;
    if exists (select 1 from public.hostels where id <> p_hostel_id and lower(code) = lower(v_code)) then
      raise exception 'VALIDATION: code';
    end if;
    v_fields := array_append(v_fields, 'code');
  end if;
  if v_type is not null and v_type <> '' then
    if v_type not in ('boys', 'girls', 'pg', 'staff') then raise exception 'VALIDATION: hostel_type'; end if;
    v_fields := array_append(v_fields, 'hostel_type');
  else
    v_type := null;
  end if;
  if p_capacity is not null then
    if p_capacity < 1 or p_capacity > 5000 then raise exception 'VALIDATION: capacity'; end if;
    v_fields := array_append(v_fields, 'capacity');
  end if;
  if p_address is not null then
    v_address := btrim(p_address);
    if char_length(v_address) > 200 then raise exception 'VALIDATION: address'; end if;
    v_fields := array_append(v_fields, 'address');
  end if;
  if p_status is not null then
    if p_status not in ('active', 'archived') then raise exception 'VALIDATION: status'; end if;
    v_fields := array_append(v_fields, 'status');
  end if;

  if p_clear_geofence and (p_latitude is not null or p_longitude is not null) then
    raise exception 'VALIDATION: geofence';
  end if;
  if (p_latitude is not null) <> (p_longitude is not null) then
    raise exception 'VALIDATION: geofence';
  end if;
  if p_latitude is not null then
    if p_latitude < -90 or p_latitude > 90 or p_longitude < -180 or p_longitude > 180 then
      raise exception 'VALIDATION: geofence';
    end if;
    v_fields := array_append(v_fields, 'geofence');
  end if;
  if p_clear_geofence then
    v_fields := array_append(v_fields, 'geofence');
  end if;
  if p_geofence_radius_m is not null then
    if p_geofence_radius_m < 20 or p_geofence_radius_m > 5000 then raise exception 'VALIDATION: geofence_radius_m'; end if;
    v_fields := array_append(v_fields, 'geofenceRadiusM');
  end if;
  if p_accuracy_threshold_m is not null then
    if p_accuracy_threshold_m < 10 or p_accuracy_threshold_m > 1000 then raise exception 'VALIDATION: accuracy_threshold_m'; end if;
    v_fields := array_append(v_fields, 'accuracyThresholdM');
  end if;
  if p_freshness_threshold_s is not null then
    if p_freshness_threshold_s < 30 or p_freshness_threshold_s > 3600 then raise exception 'VALIDATION: freshness_threshold_s'; end if;
    v_fields := array_append(v_fields, 'freshnessThresholdS');
  end if;
  if p_manual_verification_policy is not null then
    if p_manual_verification_policy not in ('allow_with_reason', 'gps_only') then
      raise exception 'VALIDATION: manual_verification_policy';
    end if;
    v_fields := array_append(v_fields, 'manualVerificationPolicy');
  end if;

  update public.hostels
     set name = coalesce(v_name, name),
         code = coalesce(v_code, code),
         hostel_type = coalesce(v_type, hostel_type),
         capacity = coalesce(p_capacity, capacity),
         address = coalesce(v_address, address),
         status = coalesce(p_status, status),
         latitude = case
           when p_clear_geofence then null
           when p_latitude is not null then p_latitude
           else latitude
         end,
         longitude = case
           when p_clear_geofence then null
           when p_longitude is not null then p_longitude
           else longitude
         end,
         geofence_radius_m = coalesce(p_geofence_radius_m, geofence_radius_m),
         accuracy_threshold_m = coalesce(p_accuracy_threshold_m, accuracy_threshold_m),
         freshness_threshold_s = coalesce(p_freshness_threshold_s, freshness_threshold_s),
         manual_verification_policy = coalesce(p_manual_verification_policy, manual_verification_policy)
   where id = v_hostel.id returning * into v_hostel;

  perform private.write_audit(
    v_actor.id, 'hostel.update', 'hostel', v_hostel.id::text,
    format('Hostel updated: %s (%s)', v_hostel.name, v_hostel.code),
    jsonb_build_object('fields', to_jsonb(v_fields),
                       'geofenceConfigured', (v_hostel.latitude is not null and v_hostel.longitude is not null))
  );
  return v_hostel;
end;
$$;

create or replace function public.manager_archive_hostel(
  p_hostel_id uuid,
  p_archived boolean default true
) returns public.hostels
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_hostel public.hostels;
  v_archived boolean := coalesce(p_archived, true);
begin
  v_actor := private.require_hostel_manager();
  select * into v_hostel from public.hostels where id = p_hostel_id for update;
  if not found then raise exception 'NOT_FOUND: hostel not found'; end if;
  update public.hostels
     set status = case when v_archived then 'archived' else 'active' end
   where id = v_hostel.id returning * into v_hostel;
  perform private.write_audit(
    v_actor.id,
    case when v_archived then 'hostel.archive' else 'hostel.restore' end,
    'hostel', v_hostel.id::text,
    format('%s %s (history kept)', v_hostel.name, case when v_archived then 'archived' else 'restored' end),
    '{}'::jsonb
  );
  return v_hostel;
end;
$$;

-- ───────────────────────────── 5. manager warden RPCs ─────────────────────────────
create or replace function public.manager_create_warden(
  p_full_name text,
  p_email text,
  p_employee_id text default null,
  p_hostel_ids uuid[] default '{}'::uuid[],
  p_profile_id uuid default null
) returns public.wardens
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_full_name text := btrim(coalesce(p_full_name, ''));
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_emp text := nullif(btrim(coalesce(p_employee_id, '')), '');
  v_hostel_ids uuid[] := coalesce(p_hostel_ids, '{}'::uuid[]);
  v_profile_id uuid;
  v_warden public.wardens;
  v_seq integer;
begin
  v_actor := private.require_hostel_manager();
  if char_length(v_full_name) < 2 or char_length(v_full_name) > 100 then raise exception 'VALIDATION: full_name'; end if;
  if char_length(v_email) < 3 or char_length(v_email) > 200 or position('@' in v_email) <= 1 then raise exception 'VALIDATION: email'; end if;
  if exists (select 1 from public.profiles where lower(email) = v_email) then raise exception 'VALIDATION: email'; end if;

  if v_emp is null then
    v_seq := 1000 + (select count(*) from public.wardens) + 1;
    v_emp := 'W-' || v_seq::text;
    while exists (select 1 from public.wardens where employee_id = v_emp) loop
      v_seq := v_seq + 1;
      v_emp := 'W-' || v_seq::text;
    end loop;
  else
    if char_length(v_emp) > 40 then raise exception 'VALIDATION: employee_id'; end if;
    if exists (select 1 from public.wardens where employee_id = v_emp) then raise exception 'VALIDATION: employee_id'; end if;
  end if;

  if exists (
    select 1 from unnest(v_hostel_ids) hid
     where not exists (select 1 from public.hostels h where h.id = hid)
  ) then
    raise exception 'VALIDATION: hostel_ids';
  end if;
  select coalesce(array_agg(distinct hid), '{}'::uuid[]) into v_hostel_ids
    from unnest(v_hostel_ids) hid;

  if p_profile_id is null then
    v_profile_id := gen_random_uuid();
  else
    if exists (select 1 from public.profiles where id = p_profile_id) then
      raise exception 'VALIDATION: profile_id';
    end if;
    v_profile_id := p_profile_id;
  end if;

  insert into public.profiles (id, role, full_name, email, phone, status)
  values (v_profile_id, 'warden', v_full_name, v_email, '', 'active');
  insert into public.user_preferences (profile_id) values (v_profile_id)
  on conflict (profile_id) do nothing;

  insert into public.wardens (profile_id, employee_id, status, training_completed)
  values (v_profile_id, v_emp, 'active', false)
  returning * into v_warden;

  insert into public.hostel_wardens (warden_id, hostel_id, assigned_at)
  select v_warden.id, hid, now() from unnest(v_hostel_ids) hid
  on conflict (warden_id, hostel_id) do nothing;

  perform private.write_audit(
    v_actor.id, 'warden.create', 'warden', v_warden.id::text,
    format('Warden created: %s (%s)', v_full_name, v_emp),
    jsonb_build_object('profileId', v_profile_id, 'hostelIds', to_jsonb(v_hostel_ids))
  );
  return v_warden;
end;
$$;

create or replace function public.manager_update_warden(
  p_warden_id uuid,
  p_full_name text default null,
  p_email text default null,
  p_phone text default null,
  p_employee_id text default null,
  p_hostel_ids uuid[] default null,
  p_status text default null,
  p_training_completed boolean default null,
  p_responsibilities jsonb default null
) returns public.wardens
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_warden public.wardens;
  v_profile public.profiles;
  v_name text;
  v_email text;
  v_phone text;
  v_emp text;
  v_fields text[] := '{}';
  v_hostel_ids uuid[];
  v_effective_hostels uuid[];
  v_responsibilities jsonb;
begin
  v_actor := private.require_hostel_manager();
  select * into v_warden from public.wardens where id = p_warden_id for update;
  if not found then raise exception 'NOT_FOUND: warden not found'; end if;
  select * into v_profile from public.profiles where id = v_warden.profile_id for update;

  if p_full_name is not null then
    v_name := btrim(p_full_name);
    if char_length(v_name) < 2 or char_length(v_name) > 100 then raise exception 'VALIDATION: full_name'; end if;
    v_fields := array_append(v_fields, 'fullName');
  end if;
  if p_email is not null then
    v_email := lower(btrim(p_email));
    if char_length(v_email) < 3 or char_length(v_email) > 200 or position('@' in v_email) <= 1 then raise exception 'VALIDATION: email'; end if;
    if exists (select 1 from public.profiles where id <> v_profile.id and lower(email) = v_email) then raise exception 'VALIDATION: email'; end if;
    v_fields := array_append(v_fields, 'email');
  end if;
  if p_phone is not null then
    v_phone := btrim(p_phone);
    if char_length(v_phone) > 30 then raise exception 'VALIDATION: phone'; end if;
    v_fields := array_append(v_fields, 'phone');
  end if;
  if p_employee_id is not null then
    v_emp := btrim(p_employee_id);
    if char_length(v_emp) < 1 or char_length(v_emp) > 40 then raise exception 'VALIDATION: employee_id'; end if;
    if exists (select 1 from public.wardens where id <> v_warden.id and employee_id = v_emp) then raise exception 'VALIDATION: employee_id'; end if;
    v_fields := array_append(v_fields, 'employeeId');
  end if;
  if p_status is not null then
    if p_status not in ('active', 'inactive') then raise exception 'VALIDATION: status'; end if;
    v_fields := array_append(v_fields, 'status');
  end if;
  if p_training_completed is not null then
    v_fields := array_append(v_fields, 'trainingCompleted');
  end if;
  if p_hostel_ids is not null then
    if exists (
      select 1 from unnest(p_hostel_ids) hid
       where not exists (select 1 from public.hostels h where h.id = hid)
    ) then
      raise exception 'VALIDATION: hostel_ids';
    end if;
    v_fields := array_append(v_fields, 'hostelIds');
    select coalesce(array_agg(distinct hid), '{}'::uuid[]) into v_hostel_ids
      from unnest(p_hostel_ids) hid;
  else
    select coalesce(array_agg(hw.hostel_id), '{}'::uuid[]) into v_hostel_ids
      from public.hostel_wardens hw where hw.warden_id = v_warden.id;
  end if;
  v_effective_hostels := coalesce(v_hostel_ids, '{}'::uuid[]);

  if p_responsibilities is not null then
    v_responsibilities := private.normalize_warden_responsibilities(p_responsibilities, v_effective_hostels);
    v_fields := array_append(v_fields, 'responsibilities');
  elsif p_hostel_ids is not null then
    select coalesce(jsonb_agg(elem), '[]'::jsonb) into v_responsibilities
      from jsonb_array_elements(v_warden.responsibilities) elem
     where (elem ->> 'hostelId')::uuid = any(v_effective_hostels);
  end if;

  update public.profiles
     set full_name = coalesce(v_name, full_name),
         email = coalesce(v_email, email),
         phone = coalesce(v_phone, phone),
         status = coalesce(p_status, status)
   where id = v_profile.id;

  update public.wardens
     set employee_id = coalesce(v_emp, employee_id),
         status = coalesce(p_status, status),
         training_completed = coalesce(p_training_completed, training_completed),
         responsibilities = coalesce(v_responsibilities, responsibilities)
   where id = v_warden.id returning * into v_warden;

  if p_hostel_ids is not null then
    delete from public.hostel_wardens
     where warden_id = v_warden.id and not (hostel_id = any(v_effective_hostels));
    insert into public.hostel_wardens (warden_id, hostel_id, assigned_at)
    select v_warden.id, hid, now() from unnest(v_effective_hostels) hid
    on conflict (warden_id, hostel_id) do nothing;
  end if;

  perform private.write_audit(
    v_actor.id, 'warden.update', 'warden', v_warden.id::text,
    format('Warden updated: %s', coalesce(v_name, v_profile.full_name)),
    jsonb_build_object('fields', to_jsonb(v_fields), 'status', v_warden.status,
                       'hostelIds', coalesce(to_jsonb(v_hostel_ids), '[]'::jsonb),
                       'responsibilities', v_warden.responsibilities)
  );
  return v_warden;
end;
$$;

create or replace function public.manager_set_warden_hostels(
  p_warden_id uuid,
  p_hostel_ids uuid[]
) returns public.wardens
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_warden public.wardens;
  v_hostel_ids uuid[] := coalesce(p_hostel_ids, '{}'::uuid[]);
  v_names text;
begin
  v_actor := private.require_hostel_manager();
  select * into v_warden from public.wardens where id = p_warden_id for update;
  if not found then raise exception 'NOT_FOUND: warden not found'; end if;

  if exists (
    select 1 from unnest(v_hostel_ids) hid
     where not exists (select 1 from public.hostels h where h.id = hid)
  ) then
    raise exception 'VALIDATION: hostel_ids';
  end if;
  select coalesce(array_agg(distinct hid), '{}'::uuid[]) into v_hostel_ids
    from unnest(v_hostel_ids) hid;

  delete from public.hostel_wardens
   where warden_id = v_warden.id and not (hostel_id = any(v_hostel_ids));
  insert into public.hostel_wardens (warden_id, hostel_id, assigned_at)
  select v_warden.id, hid, now() from unnest(v_hostel_ids) hid
  on conflict (warden_id, hostel_id) do nothing;

  select string_agg(h.name, ', ' order by h.name) into v_names
    from public.hostels h where h.id = any(v_hostel_ids);

  perform private.write_audit(
    v_actor.id, 'warden.assign', 'warden', v_warden.id::text,
    format('%s assigned to: %s',
      (select p.full_name from public.profiles p where p.id = v_warden.profile_id),
      coalesce(v_names, 'no hostels')),
    jsonb_build_object('hostelIds', to_jsonb(v_hostel_ids))
  );
  return v_warden;
end;
$$;

create or replace function public.manager_reset_warden_access(p_warden_id uuid)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_warden public.wardens;
  v_profile public.profiles;
begin
  v_actor := private.require_hostel_manager();
  select * into v_warden from public.wardens where id = p_warden_id for update;
  if not found then raise exception 'NOT_FOUND: warden not found'; end if;
  select * into v_profile from public.profiles where id = v_warden.profile_id;
  if not found then raise exception 'NOT_FOUND: warden profile not found'; end if;

  update public.app_sessions
     set revoked_at = now()
   where profile_id = v_profile.id and revoked_at is null;

  perform private.write_audit(
    v_actor.id, 'warden.reset_access', 'warden', v_warden.id::text,
    format('Access reset for %s (sign-in credentials reset out-of-band)', v_profile.full_name),
    jsonb_build_object('profileId', v_profile.id)
  );

  insert into public.notifications (recipient_profile_id, type, title, body, link)
  values (
    v_profile.id, 'admin', 'Your access was reset',
    'The owner reset your sign-in access. Contact the hostel office to set a new password.',
    '/warden/settings'
  );
  return true;
end;
$$;

create or replace function public.manager_generate_warden(
  p_hostel_id uuid,
  p_profile_id uuid default null,
  p_warden_id uuid default null
) returns public.wardens
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_hostel public.hostels;
  v_names text[] := array[
    'Meera Krishnan', 'Rajeshwari Rao', 'Harish Chandra', 'Sridevi Nair', 'Anil Kumar',
    'Vasundhara Devi', 'Nagesh Rao', 'Kalyani Prasad', 'Bhaskar Reddy', 'Padmaja Sharma',
    'Srinath Iyer', 'Lavanya Menon', 'Mahesh Babu', 'Jyothi Lakshmi', 'Raghavendra Rao'
  ];
  v_name text;
  v_email text;
  v_emp text;
  v_profile_id uuid;
  v_warden_id uuid;
  v_seq integer;
  v_idx integer;
  v_count integer;
  v_warden public.wardens;
begin
  v_actor := private.require_hostel_manager();
  select * into v_hostel from public.hostels where id = p_hostel_id;
  if not found then raise exception 'NOT_FOUND: hostel not found'; end if;

  v_seq := 1;
  loop
    v_email := format('warden.%s.%s@hostelos.demo', lower(v_hostel.code), v_seq);
    exit when not exists (select 1 from public.profiles where lower(email) = v_email);
    v_seq := v_seq + 1;
  end loop;

  select count(*) into v_count from public.wardens;
  v_idx := (v_count % array_length(v_names, 1)) + 1;
  v_name := v_names[v_idx];
  while exists (select 1 from public.profiles where full_name = v_name) loop
    v_idx := (v_idx % array_length(v_names, 1)) + 1;
    v_name := v_names[v_idx];
    if v_name = v_names[(v_count % array_length(v_names, 1)) + 1] then
      v_name := format('%s %s', v_name, v_seq);
      exit;
    end if;
  end loop;

  v_seq := 1000 + (select count(*) from public.wardens) + 1;
  v_emp := 'W-' || v_seq::text;
  while exists (select 1 from public.wardens where employee_id = v_emp) loop
    v_seq := v_seq + 1;
    v_emp := 'W-' || v_seq::text;
  end loop;

  if p_profile_id is null then
    v_profile_id := gen_random_uuid();
  else
    if exists (select 1 from public.profiles where id = p_profile_id) then
      raise exception 'VALIDATION: profile_id';
    end if;
    v_profile_id := p_profile_id;
  end if;

  insert into public.profiles (id, role, full_name, email, phone, status)
  values (v_profile_id, 'warden', v_name, v_email, '', 'active');
  insert into public.user_preferences (profile_id) values (v_profile_id)
  on conflict (profile_id) do nothing;

  if p_warden_id is null then
    v_warden_id := gen_random_uuid();
  else
    if exists (select 1 from public.wardens where id = p_warden_id) then
      raise exception 'VALIDATION: warden_id';
    end if;
    v_warden_id := p_warden_id;
  end if;

  insert into public.wardens (id, profile_id, employee_id, status, training_completed)
  values (v_warden_id, v_profile_id, v_emp, 'active', false)
  returning * into v_warden;

  insert into public.hostel_wardens (warden_id, hostel_id, assigned_at)
  values (v_warden.id, v_hostel.id, now())
  on conflict (warden_id, hostel_id) do nothing;

  perform private.write_audit(
    v_actor.id, 'warden.generate', 'warden', v_warden.id::text,
    format('Warden generated: %s (%s) for %s', v_name, v_emp, v_hostel.name),
    jsonb_build_object('profileId', v_profile_id, 'hostelIds', jsonb_build_array(v_hostel.id), 'email', v_email)
  );
  return v_warden;
end;
$$;

-- ───────────────────────────── 6. manager staff RPCs ─────────────────────────────
create or replace function public.manager_create_staff(
  p_hostel_id uuid,
  p_full_name text,
  p_role text,
  p_employee_id text default null,
  p_phone text default '',
  p_staff_id uuid default null
) returns public.staff_members
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_hostel public.hostels;
  v_name text := btrim(coalesce(p_full_name, ''));
  v_role text := lower(btrim(coalesce(p_role, '')));
  v_emp text := nullif(btrim(coalesce(p_employee_id, '')), '');
  v_phone text := btrim(coalesce(p_phone, ''));
  v_id uuid;
  v_member public.staff_members;
  v_seq integer;
begin
  v_actor := private.require_hostel_manager();
  select * into v_hostel from public.hostels where id = p_hostel_id;
  if not found then raise exception 'VALIDATION: hostel_id'; end if;
  if char_length(v_name) < 2 or char_length(v_name) > 100 then raise exception 'VALIDATION: full_name'; end if;
  if v_role not in ('assistant_warden', 'caretaker', 'cook', 'security', 'housekeeping', 'maintenance', 'office') then
    raise exception 'VALIDATION: role';
  end if;
  if char_length(v_phone) > 30 then raise exception 'VALIDATION: phone'; end if;

  if v_emp is null then
    v_seq := 1000 + (select count(*) from public.staff_members) + 1;
    v_emp := 'S-' || v_seq::text;
    while exists (select 1 from public.staff_members where employee_id = v_emp) loop
      v_seq := v_seq + 1;
      v_emp := 'S-' || v_seq::text;
    end loop;
  else
    if char_length(v_emp) > 40 then raise exception 'VALIDATION: employee_id'; end if;
    if exists (select 1 from public.staff_members where employee_id = v_emp) then raise exception 'VALIDATION: employee_id'; end if;
  end if;

  if p_staff_id is null then
    v_id := gen_random_uuid();
  else
    if exists (select 1 from public.staff_members where id = p_staff_id) then raise exception 'VALIDATION: staff_id'; end if;
    v_id := p_staff_id;
  end if;

  insert into public.staff_members (id, hostel_id, full_name, role, employee_id, phone, status)
  values (v_id, p_hostel_id, v_name, v_role, v_emp, v_phone, 'active')
  returning * into v_member;

  perform private.write_audit(
    v_actor.id, 'staff.create', 'staff', v_member.id::text,
    format('Staff added: %s (%s) at %s', v_member.full_name, v_member.role, v_hostel.name),
    jsonb_build_object('hostelId', v_member.hostel_id, 'role', v_member.role, 'employeeId', v_member.employee_id)
  );
  return v_member;
end;
$$;

create or replace function public.manager_generate_staff(
  p_hostel_id uuid,
  p_role text,
  p_staff_id uuid default null
) returns public.staff_members
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_hostel public.hostels;
  v_names text[] := array[
    'Ravi Kumar', 'Priya Nair', 'Suresh Babu', 'Anitha Reddy', 'Manoj Verma',
    'Lakshmi Prasanna', 'Kiran Kumar', 'Deepa Menon', 'Rahul Shetty', 'Swathi Rao',
    'Naveen Reddy', 'Pooja Sharma', 'Vijay Bhaskar', 'Sneha Patel', 'Arun Joshi',
    'Bhavani Devi', 'Ganesh Naik', 'Divya Sree', 'Prasad Murthy', 'Rekha Singh'
  ];
  v_role text := lower(btrim(coalesce(p_role, '')));
  v_name text;
  v_emp text;
  v_id uuid;
  v_seq integer;
  v_idx integer;
  v_count integer;
  v_member public.staff_members;
begin
  v_actor := private.require_hostel_manager();
  select * into v_hostel from public.hostels where id = p_hostel_id;
  if not found then raise exception 'VALIDATION: hostel_id'; end if;
  if v_role not in ('assistant_warden', 'caretaker', 'cook', 'security', 'housekeeping', 'maintenance', 'office') then
    raise exception 'VALIDATION: role';
  end if;

  select count(*) into v_count from public.staff_members;
  v_idx := (v_count % array_length(v_names, 1)) + 1;
  v_name := v_names[v_idx];
  while exists (select 1 from public.staff_members where full_name = v_name) loop
    v_idx := (v_idx % array_length(v_names, 1)) + 1;
    v_name := v_names[v_idx];
    if v_name = v_names[(v_count % array_length(v_names, 1)) + 1] then
      v_name := format('%s %s', v_name, v_count + 1);
      exit;
    end if;
  end loop;

  v_seq := 1000 + (select count(*) from public.staff_members) + 1;
  v_emp := 'S-' || v_seq::text;
  while exists (select 1 from public.staff_members where employee_id = v_emp) loop
    v_seq := v_seq + 1;
    v_emp := 'S-' || v_seq::text;
  end loop;

  if p_staff_id is null then
    v_id := gen_random_uuid();
  else
    if exists (select 1 from public.staff_members where id = p_staff_id) then raise exception 'VALIDATION: staff_id'; end if;
    v_id := p_staff_id;
  end if;

  insert into public.staff_members (id, hostel_id, full_name, role, employee_id, phone, status)
  values (v_id, p_hostel_id, v_name, v_role, v_emp, format('+91 00000 5%s', lpad((1000 + v_count + 1)::text, 4, '0')), 'active')
  returning * into v_member;

  perform private.write_audit(
    v_actor.id, 'staff.generate', 'staff', v_member.id::text,
    format('Staff generated: %s (%s) for %s', v_member.full_name, v_role, v_hostel.name),
    jsonb_build_object('hostelId', v_member.hostel_id, 'role', v_role, 'employeeId', v_member.employee_id)
  );
  return v_member;
end;
$$;

create or replace function public.manager_update_staff(
  p_staff_id uuid,
  p_full_name text default null,
  p_role text default null,
  p_employee_id text default null,
  p_phone text default null,
  p_status text default null,
  p_hostel_id uuid default null
) returns public.staff_members
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_member public.staff_members;
  v_name text;
  v_role text;
  v_emp text;
  v_phone text;
  v_status text;
  v_fields text[] := '{}';
begin
  v_actor := private.require_hostel_manager();
  select * into v_member from public.staff_members where id = p_staff_id for update;
  if not found then raise exception 'NOT_FOUND: staff member not found'; end if;

  if p_full_name is not null then
    v_name := btrim(p_full_name);
    if char_length(v_name) < 2 or char_length(v_name) > 100 then raise exception 'VALIDATION: full_name'; end if;
    v_fields := array_append(v_fields, 'fullName');
  end if;
  if p_role is not null then
    v_role := lower(btrim(p_role));
    if v_role not in ('assistant_warden', 'caretaker', 'cook', 'security', 'housekeeping', 'maintenance', 'office') then
      raise exception 'VALIDATION: role';
    end if;
    v_fields := array_append(v_fields, 'role');
  end if;
  if p_employee_id is not null then
    v_emp := btrim(p_employee_id);
    if char_length(v_emp) < 1 or char_length(v_emp) > 40 then raise exception 'VALIDATION: employee_id'; end if;
    if exists (select 1 from public.staff_members where id <> v_member.id and employee_id = v_emp) then
      raise exception 'VALIDATION: employee_id';
    end if;
    v_fields := array_append(v_fields, 'employeeId');
  end if;
  if p_phone is not null then
    v_phone := btrim(p_phone);
    if char_length(v_phone) > 30 then raise exception 'VALIDATION: phone'; end if;
    v_fields := array_append(v_fields, 'phone');
  end if;
  if p_status is not null then
    v_status := lower(btrim(p_status));
    if v_status not in ('active', 'inactive') then raise exception 'VALIDATION: status'; end if;
    v_fields := array_append(v_fields, 'status');
  end if;
  if p_hostel_id is not null then
    if not exists (select 1 from public.hostels where id = p_hostel_id) then raise exception 'VALIDATION: hostel_id'; end if;
    v_fields := array_append(v_fields, 'hostelId');
  end if;

  update public.staff_members
     set full_name = coalesce(v_name, full_name),
         role = coalesce(v_role, role),
         employee_id = coalesce(v_emp, employee_id),
         phone = coalesce(v_phone, phone),
         status = coalesce(v_status, status),
         hostel_id = coalesce(p_hostel_id, hostel_id)
   where id = v_member.id
   returning * into v_member;

  perform private.write_audit(
    v_actor.id, 'staff.update', 'staff', v_member.id::text,
    format('Staff updated: %s (%s)', v_member.full_name, v_member.employee_id),
    jsonb_build_object('fields', to_jsonb(v_fields), 'hostelId', v_member.hostel_id, 'status', v_member.status)
  );
  return v_member;
end;
$$;

create or replace function public.manager_assign_staff(
  p_staff_id uuid,
  p_hostel_id uuid
) returns public.staff_members
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_member public.staff_members;
  v_hostel public.hostels;
begin
  v_actor := private.require_hostel_manager();
  select * into v_member from public.staff_members where id = p_staff_id for update;
  if not found then raise exception 'NOT_FOUND: staff member not found'; end if;
  select * into v_hostel from public.hostels where id = p_hostel_id;
  if not found then raise exception 'VALIDATION: hostel_id'; end if;

  update public.staff_members set hostel_id = p_hostel_id where id = v_member.id returning * into v_member;

  perform private.write_audit(
    v_actor.id, 'staff.assign', 'staff', v_member.id::text,
    format('%s assigned to %s', v_member.full_name, v_hostel.name),
    jsonb_build_object('hostelId', p_hostel_id)
  );
  return v_member;
end;
$$;

-- ───────────────────────────── 7. grants ─────────────────────────────
revoke all on function public.admin_create_monitor(text, text, text, uuid) from public, anon;
revoke all on function public.admin_set_monitor_status(uuid, text) from public, anon;
revoke all on function public.manager_create_hostel(uuid, text, text, text, integer, text, text) from public, anon;
revoke all on function public.manager_update_hostel(uuid, text, text, text, integer, text, text, text, double precision, double precision, integer, integer, integer, text, boolean) from public, anon;
revoke all on function public.manager_archive_hostel(uuid, boolean) from public, anon;
revoke all on function public.manager_create_warden(text, text, text, uuid[], uuid) from public, anon;
revoke all on function public.manager_update_warden(uuid, text, text, text, text, uuid[], text, boolean, jsonb) from public, anon;
revoke all on function public.manager_set_warden_hostels(uuid, uuid[]) from public, anon;
revoke all on function public.manager_reset_warden_access(uuid) from public, anon;
revoke all on function public.manager_generate_warden(uuid, uuid, uuid) from public, anon;
revoke all on function public.manager_create_staff(uuid, text, text, text, text, uuid) from public, anon;
revoke all on function public.manager_generate_staff(uuid, text, uuid) from public, anon;
revoke all on function public.manager_update_staff(uuid, text, text, text, text, text, uuid) from public, anon;
revoke all on function public.manager_assign_staff(uuid, uuid) from public, anon;

grant execute on function public.admin_create_monitor(text, text, text, uuid) to authenticated;
grant execute on function public.admin_set_monitor_status(uuid, text) to authenticated;
grant execute on function public.manager_create_hostel(uuid, text, text, text, integer, text, text) to authenticated;
grant execute on function public.manager_update_hostel(uuid, text, text, text, integer, text, text, text, double precision, double precision, integer, integer, integer, text, boolean) to authenticated;
grant execute on function public.manager_archive_hostel(uuid, boolean) to authenticated;
grant execute on function public.manager_create_warden(text, text, text, uuid[], uuid) to authenticated;
grant execute on function public.manager_update_warden(uuid, text, text, text, text, uuid[], text, boolean, jsonb) to authenticated;
grant execute on function public.manager_set_warden_hostels(uuid, uuid[]) to authenticated;
grant execute on function public.manager_reset_warden_access(uuid) to authenticated;
grant execute on function public.manager_generate_warden(uuid, uuid, uuid) to authenticated;
grant execute on function public.manager_create_staff(uuid, text, text, text, text, uuid) to authenticated;
grant execute on function public.manager_generate_staff(uuid, text, uuid) to authenticated;
grant execute on function public.manager_update_staff(uuid, text, text, text, text, text, uuid) to authenticated;
grant execute on function public.manager_assign_staff(uuid, uuid) to authenticated;
