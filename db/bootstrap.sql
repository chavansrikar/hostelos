-- HOSTELOS — database bootstrap (Neon / plain PostgreSQL)
-- Provides the minimal auth schema + API roles that the RLS policies and
-- SECURITY DEFINER RPCs rely on. Safe to re-run (idempotent).
--
-- Roles:
--   anon          unauthenticated API role (no table access; deny-by-default)
--   authenticated signed-in application role; RLS applies (NOBYPASSRLS)
--   service_role  trusted server-side role (BYPASSRLS)
--
-- The application server connects as the database owner (e.g. neondb_owner),
-- runs ordinary queries as `authenticated` with `SET LOCAL ROLE authenticated`
-- and `request.jwt.claim.sub = <profile uuid>`, so every read and RPC is
-- evaluated under the exact same RLS policies tested in db/tests.

create schema if not exists auth;

create table if not exists auth.users (
  id uuid primary key,
  email text
);

do $$
declare
  v_role text;
begin
  foreach v_role in array array['anon', 'authenticated', 'service_role'] loop
    if not exists (select 1 from pg_roles where rolname = v_role) then
      execute format('create role %I nologin', v_role);
    end if;
  end loop;
  -- Mirror Supabase's service_role bypass; authenticated/anon keep NOBYPASSRLS.
  execute 'alter role service_role bypassrls';
  execute 'alter role authenticated nobypassrls';
  execute 'alter role anon nobypassrls';
end $$;

-- Let the connecting owner switch into the API roles for the duration of a
-- transaction (SET LOCAL ROLE authenticated). Ignore if not permitted.
do $$
begin
  execute format('grant anon, authenticated, service_role to %I', current_user);
exception when insufficient_privilege or undefined_object then
  null;
end $$;

grant usage on schema public to anon, authenticated, service_role;
grant usage on schema auth to anon, authenticated, service_role;

-- Applied-migration ledger (managed by scripts/db-migrate.sh).
create table if not exists public.schema_migrations (
  version text primary key,
  applied_at timestamptz not null default now()
);
revoke all on public.schema_migrations from public, anon, authenticated;

-- Reads request.jwt.claim.sub first, falling back to request.jwt.claims JSON.
-- Empty string and malformed values safely resolve to NULL.
create or replace function auth.uid() returns uuid
language plpgsql
stable
as $$
declare
  v text;
begin
  v := nullif(btrim(coalesce(current_setting('request.jwt.claim.sub', true), '')), '');
  if v is null then
    v := nullif(btrim(coalesce(current_setting('request.jwt.claims', true), '')), '');
    if v is not null then
      if left(v, 1) = '{' then
        begin
          v := nullif(btrim(coalesce((v::jsonb) ->> 'sub', '')), '');
        exception when others then
          v := null;
        end;
      else
        v := null;
      end if;
    end if;
  end if;
  if v is null then
    return null;
  end if;
  begin
    return v::uuid;
  exception when invalid_text_representation then
    return null;
  end;
end;
$$;

grant execute on function auth.uid() to public, anon, authenticated, service_role;
