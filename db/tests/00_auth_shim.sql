-- Minimal Supabase auth/role shim for plain PostgreSQL 17 SQL tests.
-- Emulates auth.users, auth.uid() (JWT claim sub) and API roles.
-- Idempotent-ish so it can also be applied to an existing TEST_DATABASE_URL.

create schema if not exists auth;

create table if not exists auth.users (
  id uuid primary key,
  email text
);

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'create role anon nologin';
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'create role authenticated nologin';
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'create role service_role nologin';
  end if;
  -- Supabase's service_role bypasses RLS; mirror that in the shim.
  execute 'alter role service_role bypassrls';
end $$;

grant usage on schema public to anon, authenticated, service_role;
grant usage on schema auth to anon, authenticated, service_role;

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
        -- A raw non-JSON claims value cannot be interpreted safely.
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

-- Test helpers (invoker security: dynamic SQL runs as the calling role).
create schema if not exists tests;

create or replace function tests.assert_true(p_condition boolean, p_message text) returns void
language plpgsql as $$
begin
  if p_condition is not true then
    raise exception 'ASSERT FAILED: %', p_message;
  end if;
end;
$$;

create or replace function tests.expect_error(p_sql text, p_prefix text) returns text
language plpgsql as $$
declare
  v_err text;
  v_state text;
begin
  begin
    execute p_sql;
  exception when others then
    v_err := sqlerrm;
    v_state := sqlstate;
  end;
  if v_err is null then
    raise exception 'ASSERT FAILED: expected error prefix [%] but statement succeeded: %', p_prefix, p_sql;
  end if;
  if p_prefix is not null and p_prefix <> '' and v_err not like p_prefix || '%' then
    raise exception 'ASSERT FAILED: expected error [%] got [%] (sqlstate %) for %', p_prefix, v_err, v_state, p_sql;
  end if;
  return v_err;
end;
$$;

grant usage on schema tests to public, anon, authenticated, service_role;
grant execute on function tests.assert_true(boolean, text) to public, anon, authenticated, service_role;
grant execute on function tests.expect_error(text, text) to public, anon, authenticated, service_role;
