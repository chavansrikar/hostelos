-- 16_rate_limits.sql — DB-29: distributed fixed-window rate limiting.
-- The windows table is private (RLS + no grants); only service_role can
-- execute consume_rate_limit. Attempts beyond the limit are rejected without
-- being counted and windows reset at the next boundary.
\set ON_ERROR_STOP on
begin;

-- ───────────────────────────── schema + privileges ─────────────────────────────
do $$
begin
  if not exists (
    select 1 from pg_tables
     where schemaname = 'public' and tablename = 'api_rate_limit_windows'
  ) then
    raise exception 'ASSERT FAILED: api_rate_limit_windows table missing';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.api_rate_limit_windows'::regclass) then
    raise exception 'ASSERT FAILED: api_rate_limit_windows RLS is not enabled';
  end if;
  if has_table_privilege('anon', 'public.api_rate_limit_windows', 'SELECT') then
    raise exception 'ASSERT FAILED: anon can read api_rate_limit_windows';
  end if;
  if has_table_privilege('authenticated', 'public.api_rate_limit_windows', 'SELECT') then
    raise exception 'ASSERT FAILED: authenticated can read api_rate_limit_windows';
  end if;
  if has_table_privilege('anon', 'public.api_rate_limit_windows', 'INSERT') then
    raise exception 'ASSERT FAILED: anon can insert api_rate_limit_windows';
  end if;
  if has_table_privilege('authenticated', 'public.api_rate_limit_windows', 'INSERT') then
    raise exception 'ASSERT FAILED: authenticated can insert api_rate_limit_windows';
  end if;
  if has_function_privilege('anon', 'public.consume_rate_limit(text, integer, integer, timestamptz)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: anon can execute consume_rate_limit';
  end if;
  if has_function_privilege('authenticated', 'public.consume_rate_limit(text, integer, integer, timestamptz)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: authenticated can execute consume_rate_limit';
  end if;
  if not has_function_privilege('service_role', 'public.consume_rate_limit(text, integer, integer, timestamptz)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: service_role cannot execute consume_rate_limit';
  end if;
end $$;

set local role anon;
select tests.expect_error($$select public.consume_rate_limit('x', 1, 60, now())$$, '');
select tests.expect_error($$select * from public.api_rate_limit_windows$$, '');
reset role;

set local role authenticated;
select tests.expect_error($$select public.consume_rate_limit('x', 1, 60, now())$$, '');
select tests.expect_error($$select * from public.api_rate_limit_windows$$, '');
reset role;

-- ───────────────────────────── fixed window behavior ─────────────────────────────
set local role service_role;

select tests.assert_true(
  (public.consume_rate_limit('test:window', 2, 60, '2026-01-01T00:00:05Z'::timestamptz) ->> 'allowed')::boolean,
  'first hit in a window is allowed');
select tests.assert_true(
  (public.consume_rate_limit('test:window', 2, 60, '2026-01-01T00:00:10Z'::timestamptz) ->> 'remaining')::int = 0,
  'second hit leaves zero remaining');
select tests.assert_true(
  not (public.consume_rate_limit('test:window', 2, 60, '2026-01-01T00:00:20Z'::timestamptz) ->> 'allowed')::boolean,
  'third hit beyond the limit is rejected');
select tests.assert_true(
  (public.consume_rate_limit('test:window', 2, 60, '2026-01-01T00:00:30Z'::timestamptz) ->> 'remaining')::int = 0,
  'rejected hits are not counted');
select tests.assert_true(
  ((public.consume_rate_limit('test:window', 2, 60, '2026-01-01T00:00:05Z'::timestamptz) ->> 'resetAt')::timestamptz)
    = '2026-01-01T00:01:00Z'::timestamptz,
  'resetAt is the next fixed-window boundary');
select tests.assert_true(
  (public.consume_rate_limit('test:window', 2, 60, '2026-01-01T00:01:00Z'::timestamptz) ->> 'allowed')::boolean,
  'next window allows requests again');
select tests.assert_true(
  (public.consume_rate_limit('other:window', 2, 60, '2026-01-01T00:00:05Z'::timestamptz) ->> 'remaining')::int = 1,
  'buckets are independent');

-- ───────────────────────────── validation ─────────────────────────────
select tests.expect_error($$select public.consume_rate_limit('', 1, 60, now())$$, 'VALIDATION');
select tests.expect_error($$select public.consume_rate_limit('   ', 1, 60, now())$$, 'VALIDATION');
select tests.expect_error($$select public.consume_rate_limit(repeat('a', 201), 1, 60, now())$$, 'VALIDATION');
select tests.expect_error($$select public.consume_rate_limit('x', 0, 60, now())$$, 'VALIDATION');
select tests.expect_error($$select public.consume_rate_limit('x', -5, 60, now())$$, 'VALIDATION');
select tests.expect_error($$select public.consume_rate_limit('x', 1, 0, now())$$, 'VALIDATION');
select tests.expect_error($$select public.consume_rate_limit('x', 1, 86401, now())$$, 'VALIDATION');

-- ───────────────────────────── stale window pruning ─────────────────────────────
reset role;
delete from public.api_rate_limit_windows where bucket = 'test:prune';
set local role service_role;
select public.consume_rate_limit('test:prune', 5, 60, '2026-01-01T00:00:05Z'::timestamptz);
select public.consume_rate_limit('test:prune', 5, 60, '2026-01-01T00:30:00Z'::timestamptz);
reset role;
select tests.assert_true(
  (select count(*) from public.api_rate_limit_windows where bucket = 'test:prune') = 2,
  'windows within an hour are retained');
set local role service_role;
select public.consume_rate_limit('test:prune', 5, 60, '2026-01-01T02:00:00Z'::timestamptz);
reset role;
select tests.assert_true(
  (select count(*) from public.api_rate_limit_windows where bucket = 'test:prune') = 1,
  'opening a new window prunes windows older than an hour for that bucket');

reset role;

select tests.assert_true(true, '16_rate_limits assertions complete');
rollback;
