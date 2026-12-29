-- HOSTELOS — 0005_platform.sql
-- Application authentication tables, client-id reconciliation trigger and the
-- warden access-reset RPC. Portable plain PostgreSQL (Neon) migration.

-- ───────────────────────────── 1. application auth ─────────────────────────────
-- Sign-in credentials live outside the RLS-visible profile graph. Only the
-- server connection (table owner / service context) can read these tables;
-- they are never granted to anon/authenticated.
create table if not exists public.app_users (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  password_hash text not null,
  password_salt text not null,
  password_algo text not null default 'scrypt' check (password_algo in ('scrypt')),
  must_change_password boolean not null default false,
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  locked_until timestamptz,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.app_sessions (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  user_agent text
);
create index if not exists app_sessions_profile_idx on public.app_sessions (profile_id);
create index if not exists app_sessions_expires_idx on public.app_sessions (expires_at);

alter table public.app_users enable row level security;
alter table public.app_sessions enable row level security;
revoke all on public.app_users from public, anon, authenticated;
revoke all on public.app_sessions from public, anon, authenticated;

-- ───────────────────────────── 2. client id reconciliation ─────────────────────────────
-- The browser store applies commands optimistically with client-generated
-- UUIDs and sends the per-table ids in `hostelos.client_ids` (a JSON object
-- such as {"exit_requests":"…","profiles":"…"}). Before INSERT, this trigger
-- adopts that id when present so the optimistic UI id equals the persisted
-- primary key. When the setting is absent/invalid the column default applies.
create or replace function private.apply_client_id() returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_raw text;
  v_ids jsonb;
  v_id text;
begin
  v_raw := nullif(btrim(coalesce(current_setting('hostelos.client_ids', true), '')), '');
  if v_raw is null then
    return new;
  end if;
  begin
    v_ids := v_raw::jsonb;
  exception when others then
    return new;
  end;
  if jsonb_typeof(v_ids) <> 'object' then
    return new;
  end if;
  v_id := nullif(btrim(coalesce(v_ids ->> tg_table_name, '')), '');
  if v_id is null then
    return new;
  end if;
  begin
    new.id := v_id::uuid;
  exception when invalid_text_representation then
    return new;
  end;
  return new;
end;
$$;
revoke all on function private.apply_client_id() from public, anon, authenticated;

do $$
declare
  t text;
  tables text[] := array[
    'exit_requests', 'hostels', 'profiles', 'wardens', 'students',
    'correction_requests', 'emergency_events', 'institution_holidays',
    'hostel_announcements'
  ];
begin
  foreach t in array tables loop
    execute format('drop trigger if exists apply_client_id on public.%I', t);
    execute format(
      'create trigger apply_client_id before insert on public.%I for each row execute function private.apply_client_id()',
      t
    );
  end loop;
end $$;

-- ───────────────────────────── 3. warden access reset RPC ─────────────────────────────
-- Replaces the credentials-reset notification flow that previously only
-- existed in the client reducer. Revokes active sessions and notifies the
-- warden; a new password is issued out-of-band.
create or replace function public.admin_reset_warden_access(p_warden_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor public.profiles;
  v_warden public.wardens;
  v_profile public.profiles;
begin
  v_actor := private.require_super_admin();
  select * into v_warden from public.wardens where id = p_warden_id for update;
  if not found then
    raise exception 'NOT_FOUND: warden not found';
  end if;
  select * into v_profile from public.profiles where id = v_warden.profile_id;
  if not found then
    raise exception 'NOT_FOUND: warden profile not found';
  end if;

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

revoke all on function public.admin_reset_warden_access(uuid) from public, anon;
grant execute on function public.admin_reset_warden_access(uuid) to authenticated;
