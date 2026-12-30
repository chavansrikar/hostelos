-- HOSTELOS — 0017_rate_limits.sql
-- Distributed fixed-window rate limiting shared across all serverless
-- instances. Tables are private to the owner/service_role; only the atomic
-- `consume_rate_limit` SECURITY DEFINER RPC is callable by service_role.

create table if not exists public.api_rate_limit_windows (
  bucket text not null check (char_length(bucket) between 1 and 200),
  window_start timestamptz not null,
  hits integer not null default 0 check (hits >= 0),
  primary key (bucket, window_start)
);

alter table public.api_rate_limit_windows enable row level security;
revoke all on table public.api_rate_limit_windows from public, anon, authenticated;

-- Atomically counts one hit for `p_bucket` in the fixed window containing
-- `p_now` and returns { allowed, remaining, limit, resetAt }. Attempts beyond
-- the limit are rejected without being counted; stale windows for the bucket
-- are pruned as new windows are created.
create or replace function public.consume_rate_limit(
  p_bucket text,
  p_limit integer,
  p_window_seconds integer,
  p_now timestamptz default now()
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_window timestamptz;
  v_reset timestamptz;
  v_hits integer;
  v_allowed boolean;
begin
  if p_bucket is null or char_length(btrim(p_bucket)) = 0 or char_length(p_bucket) > 200 then
    raise exception using errcode = 'P0001', message = 'VALIDATION: p_bucket must be 1..200 characters';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 1000000 then
    raise exception using errcode = 'P0001', message = 'VALIDATION: p_limit must be between 1 and 1000000';
  end if;
  if p_window_seconds is null or p_window_seconds < 1 or p_window_seconds > 86400 then
    raise exception using errcode = 'P0001', message = 'VALIDATION: p_window_seconds must be between 1 and 86400';
  end if;

  v_window := to_timestamp(
    floor(extract(epoch from coalesce(p_now, now())) / p_window_seconds) * p_window_seconds
  );
  v_reset := v_window + make_interval(secs => p_window_seconds);

  insert into public.api_rate_limit_windows (bucket, window_start, hits)
  values (p_bucket, v_window, 1)
  on conflict (bucket, window_start) do update
    set hits = public.api_rate_limit_windows.hits + 1
    where public.api_rate_limit_windows.hits < p_limit
  returning hits into v_hits;

  v_allowed := v_hits is not null;

  if v_allowed and v_hits = 1 then
    delete from public.api_rate_limit_windows w
     where w.bucket = p_bucket
       and w.window_start < v_window - interval '1 hour';
  elsif not v_allowed then
    select w.hits into v_hits
      from public.api_rate_limit_windows w
     where w.bucket = p_bucket
       and w.window_start = v_window;
  end if;

  return jsonb_build_object(
    'allowed', v_allowed,
    'remaining', greatest(p_limit - coalesce(v_hits, p_limit), 0),
    'limit', p_limit,
    'resetAt', v_reset
  );
end;
$$;

revoke all on function public.consume_rate_limit(text, integer, integer, timestamptz)
  from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text, integer, integer, timestamptz)
  to service_role;
