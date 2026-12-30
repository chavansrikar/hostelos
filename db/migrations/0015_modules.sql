-- HOSTELOS — 0015_modules.sql
-- Unified campus modules: Canteen (menu + pre-orders) and Print/Xerox queue.
-- All writes go through SECURITY DEFINER RPCs; authenticated users can read the
-- menu and their own orders/jobs, while owner + assistant monitor (managers)
-- can read all orders/jobs and manage menu/queue status.

-- ───────────────────────────── 1. reference sequences ─────────────────────────────
create sequence if not exists public.canteen_order_code_seq start with 1001;
create sequence if not exists public.print_job_code_seq start with 1001;
revoke all on sequence public.canteen_order_code_seq from public, anon, authenticated;
revoke all on sequence public.print_job_code_seq from public, anon, authenticated;

-- ───────────────────────────── 2. tables ─────────────────────────────
create table if not exists public.canteen_menu_items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null,
  price integer not null,
  vegetarian boolean not null default true,
  available boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint canteen_menu_items_name_check check (char_length(name) between 2 and 80),
  constraint canteen_menu_items_category_check check (category in ('breakfast', 'meals', 'snacks', 'beverages')),
  constraint canteen_menu_items_price_check check (price between 1 and 5000)
);

create table if not exists public.canteen_orders (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  ordered_by uuid not null references public.profiles(id) on delete cascade,
  hostel_id uuid references public.hostels(id) on delete set null,
  lines jsonb not null,
  total integer not null,
  status text not null default 'placed',
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  status_updated_by uuid references public.profiles(id) on delete set null,
  constraint canteen_orders_code_check check (code ~ '^CQ-[0-9]{4,}$'),
  constraint canteen_orders_lines_check check (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) between 1 and 20),
  constraint canteen_orders_total_check check (total >= 0),
  constraint canteen_orders_status_check check (status in ('placed', 'preparing', 'ready', 'completed', 'cancelled')),
  constraint canteen_orders_note_check check (char_length(note) <= 300)
);

create index if not exists canteen_orders_ordered_by_idx on public.canteen_orders (ordered_by, created_at desc);
create index if not exists canteen_orders_status_idx on public.canteen_orders (status, created_at desc);

create table if not exists public.print_jobs (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  submitted_by uuid not null references public.profiles(id) on delete cascade,
  hostel_id uuid references public.hostels(id) on delete set null,
  file_name text not null,
  pages integer not null,
  copies integer not null,
  color_mode text not null,
  sides text not null,
  notes text not null default '',
  unit_price integer not null,
  total integer not null,
  status text not null default 'submitted',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  status_updated_by uuid references public.profiles(id) on delete set null,
  constraint print_jobs_code_check check (code ~ '^PR-[0-9]{4,}$'),
  constraint print_jobs_file_name_check check (char_length(file_name) between 3 and 160),
  constraint print_jobs_pages_check check (pages between 1 and 500),
  constraint print_jobs_copies_check check (copies between 1 and 50),
  constraint print_jobs_color_mode_check check (color_mode in ('bw', 'color')),
  constraint print_jobs_sides_check check (sides in ('single', 'double')),
  constraint print_jobs_notes_check check (char_length(notes) <= 300),
  constraint print_jobs_unit_price_check check (unit_price > 0),
  constraint print_jobs_total_check check (total > 0),
  constraint print_jobs_status_check check (status in ('submitted', 'printing', 'ready', 'collected', 'cancelled'))
);

create index if not exists print_jobs_submitted_by_idx on public.print_jobs (submitted_by, created_at desc);
create index if not exists print_jobs_status_idx on public.print_jobs (status, created_at desc);

-- ───────────────────────────── 3. RLS + grants ─────────────────────────────
alter table public.canteen_menu_items enable row level security;
alter table public.canteen_orders enable row level security;
alter table public.print_jobs enable row level security;

revoke all on public.canteen_menu_items from public, anon, authenticated;
revoke all on public.canteen_orders from public, anon, authenticated;
revoke all on public.print_jobs from public, anon, authenticated;

grant select on public.canteen_menu_items to authenticated;
grant select on public.canteen_orders to authenticated;
grant select on public.print_jobs to authenticated;

drop policy if exists canteen_menu_items_select on public.canteen_menu_items;
create policy canteen_menu_items_select on public.canteen_menu_items
  for select to authenticated
  using (private.is_active_user());

drop policy if exists canteen_orders_select on public.canteen_orders;
create policy canteen_orders_select on public.canteen_orders
  for select to authenticated
  using (
    private.is_active_user()
    and (ordered_by = auth.uid() or private.is_hostel_manager())
  );

drop policy if exists print_jobs_select on public.print_jobs;
create policy print_jobs_select on public.print_jobs
  for select to authenticated
  using (
    private.is_active_user()
    and (submitted_by = auth.uid() or private.is_hostel_manager())
  );

drop trigger if exists set_updated_at on public.canteen_menu_items;
create trigger set_updated_at before update on public.canteen_menu_items
  for each row execute function private.set_updated_at();
drop trigger if exists apply_client_id on public.canteen_menu_items;
create trigger apply_client_id before insert on public.canteen_menu_items
  for each row execute function private.apply_client_id();

drop trigger if exists set_updated_at on public.canteen_orders;
create trigger set_updated_at before update on public.canteen_orders
  for each row execute function private.set_updated_at();
drop trigger if exists apply_client_id on public.canteen_orders;
create trigger apply_client_id before insert on public.canteen_orders
  for each row execute function private.apply_client_id();

drop trigger if exists set_updated_at on public.print_jobs;
create trigger set_updated_at before update on public.print_jobs
  for each row execute function private.set_updated_at();
drop trigger if exists apply_client_id on public.print_jobs;
create trigger apply_client_id before insert on public.print_jobs
  for each row execute function private.apply_client_id();

-- ───────────────────────────── 4. default canteen menu ─────────────────────────────
insert into public.canteen_menu_items (id, name, category, price, vegetarian, available)
select v.id::uuid, v.name, v.category, v.price, v.vegetarian, v.available
  from (values
    ('c1000000-0000-0000-0000-000000000001', 'Idli (2 pcs) with Sambar', 'breakfast', 30, true, true),
    ('c1000000-0000-0000-0000-000000000002', 'Masala Dosa', 'breakfast', 45, true, true),
    ('c1000000-0000-0000-0000-000000000003', 'Poori Bhaji', 'breakfast', 40, true, true),
    ('c1000000-0000-0000-0000-000000000004', 'Veg Meals (Rice, Dal, Curry)', 'meals', 70, true, true),
    ('c1000000-0000-0000-0000-000000000005', 'Egg Fried Rice', 'meals', 85, false, true),
    ('c1000000-0000-0000-0000-000000000006', 'Chicken Biryani', 'meals', 140, false, true),
    ('c1000000-0000-0000-0000-000000000007', 'Samosa', 'snacks', 15, true, true),
    ('c1000000-0000-0000-0000-000000000008', 'Veg Puff', 'snacks', 20, true, true),
    ('c1000000-0000-0000-0000-000000000009', 'Masala Chai', 'beverages', 12, true, true),
    ('c1000000-0000-0000-0000-000000000010', 'Cold Coffee', 'beverages', 35, true, true),
    ('c1000000-0000-0000-0000-000000000011', 'Lemon Soda', 'beverages', 20, true, true),
    ('c1000000-0000-0000-0000-000000000012', 'Chocolate Brownie', 'snacks', 45, true, false)
  ) as v(id, name, category, price, vegetarian, available)
 where not exists (select 1 from public.canteen_menu_items);

-- ───────────────────────────── 5. canteen RPCs ─────────────────────────────
create or replace function public.canteen_place_order(
  p_items jsonb,
  p_note text default '',
  p_order_id uuid default null
) returns public.canteen_orders
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_note text := btrim(coalesce(p_note, ''));
  v_elem jsonb;
  v_menu_text text;
  v_qty_text text;
  v_qty integer;
  v_menu public.canteen_menu_items;
  v_lines jsonb := '[]'::jsonb;
  v_total integer := 0;
  v_hostel_id uuid;
  v_order public.canteen_orders;
begin
  v_actor := private.require_actor();
  if char_length(v_note) > 300 then raise exception 'VALIDATION: note'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then raise exception 'VALIDATION: items'; end if;
  if jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 20 then raise exception 'VALIDATION: items'; end if;
  if (select count(distinct value ->> 'menuItemId') from jsonb_array_elements(p_items)) <> jsonb_array_length(p_items) then
    raise exception 'VALIDATION: items';
  end if;

  for v_elem in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_elem) <> 'object' then raise exception 'VALIDATION: items'; end if;
    v_menu_text := v_elem ->> 'menuItemId';
    if v_menu_text is null or v_menu_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'VALIDATION: items';
    end if;
    v_qty_text := v_elem ->> 'quantity';
    if v_qty_text is null or v_qty_text !~ '^[0-9]+$' then raise exception 'VALIDATION: items'; end if;
    v_qty := v_qty_text::integer;
    if v_qty < 1 or v_qty > 20 then raise exception 'VALIDATION: items'; end if;

    select * into v_menu from public.canteen_menu_items where id = v_menu_text::uuid;
    if not found then raise exception 'VALIDATION: items'; end if;
    if not v_menu.available then raise exception 'VALIDATION: items'; end if;

    v_lines := v_lines || jsonb_build_array(jsonb_build_object(
      'menuItemId', v_menu.id,
      'name', v_menu.name,
      'price', v_menu.price,
      'quantity', v_qty
    ));
    v_total := v_total + (v_menu.price * v_qty);
  end loop;

  if v_actor.role = 'student' then
    select s.hostel_id into v_hostel_id
      from public.students s
     where s.profile_id = v_actor.id and s.status = 'active'
     limit 1;
  end if;

  if p_order_id is not null and exists (select 1 from public.canteen_orders where id = p_order_id) then
    raise exception 'VALIDATION: order_id';
  end if;

  insert into public.canteen_orders
    (id, code, ordered_by, hostel_id, lines, total, status, note)
  values (
    coalesce(p_order_id, gen_random_uuid()),
    'CQ-' || lpad(nextval('public.canteen_order_code_seq'::regclass)::text, 4, '0'),
    v_actor.id, v_hostel_id, v_lines, v_total, 'placed', v_note
  )
  returning * into v_order;

  perform private.write_audit(
    v_actor.id, 'canteen.order.place', 'canteen_order', v_order.id::text,
    format('Canteen order %s placed by %s (₹%s)', v_order.code, v_actor.full_name, v_order.total),
    jsonb_build_object('code', v_order.code, 'total', v_order.total,
                       'lines', jsonb_array_length(v_order.lines), 'hostelId', v_order.hostel_id)
  );
  return v_order;
end;
$$;

create or replace function public.canteen_update_order_status(
  p_order_id uuid,
  p_status text
) returns public.canteen_orders
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_order public.canteen_orders;
  v_target text := lower(btrim(coalesce(p_status, '')));
  v_from text;
  v_next text;
  v_manager boolean;
begin
  v_actor := private.require_actor();
  select * into v_order from public.canteen_orders where id = p_order_id for update;
  if not found then raise exception 'NOT_FOUND: canteen order not found'; end if;
  v_from := v_order.status;
  v_manager := v_actor.role in ('super_admin', 'monitor');

  if v_target not in ('preparing', 'ready', 'completed', 'cancelled') then
    raise exception 'VALIDATION: status';
  end if;

  if v_target = 'cancelled' then
    if not v_manager and v_order.ordered_by <> v_actor.id then
      raise exception 'FORBIDDEN: you cannot cancel this order';
    end if;
    if v_from not in ('placed', 'preparing', 'ready') then
      raise exception 'INVALID_TRANSITION: order cannot be cancelled while %', v_from;
    end if;
  else
    if not v_manager then
      raise exception 'FORBIDDEN: only the owner or an assistant monitor can update canteen orders';
    end if;
    v_next := case v_from
      when 'placed' then 'preparing'
      when 'preparing' then 'ready'
      when 'ready' then 'completed'
      else null
    end;
    if v_next is distinct from v_target then
      raise exception 'INVALID_TRANSITION: an order cannot move from % to %', v_from, v_target;
    end if;
  end if;

  update public.canteen_orders
     set status = v_target,
         updated_at = now(),
         status_updated_by = v_actor.id
   where id = v_order.id
   returning * into v_order;

  perform private.write_audit(
    v_actor.id, 'canteen.order_status', 'canteen_order', v_order.id::text,
    format('Canteen order %s: %s → %s', v_order.code, v_from, v_target),
    jsonb_build_object('orderId', v_order.id, 'code', v_order.code, 'from', v_from, 'to', v_target)
  );
  return v_order;
end;
$$;

create or replace function public.canteen_create_menu_item(
  p_name text,
  p_category text,
  p_price integer,
  p_vegetarian boolean default true,
  p_menu_item_id uuid default null
) returns public.canteen_menu_items
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_name text := btrim(coalesce(p_name, ''));
  v_category text := lower(btrim(coalesce(p_category, '')));
  v_item public.canteen_menu_items;
begin
  v_actor := private.require_hostel_manager();
  if char_length(v_name) < 2 or char_length(v_name) > 80 then raise exception 'VALIDATION: name'; end if;
  if v_category not in ('breakfast', 'meals', 'snacks', 'beverages') then raise exception 'VALIDATION: category'; end if;
  if p_price is null or p_price < 1 or p_price > 5000 then raise exception 'VALIDATION: price'; end if;
  if p_menu_item_id is not null and exists (select 1 from public.canteen_menu_items where id = p_menu_item_id) then
    raise exception 'VALIDATION: menu_item_id';
  end if;

  insert into public.canteen_menu_items (id, name, category, price, vegetarian, available)
  values (coalesce(p_menu_item_id, gen_random_uuid()), v_name, v_category, p_price, coalesce(p_vegetarian, true), true)
  returning * into v_item;

  perform private.write_audit(
    v_actor.id, 'canteen.menu.create', 'canteen_menu_item', v_item.id::text,
    format('Menu item added: %s (₹%s)', v_item.name, v_item.price),
    jsonb_build_object('category', v_item.category, 'price', v_item.price, 'vegetarian', v_item.vegetarian)
  );
  return v_item;
end;
$$;

create or replace function public.canteen_update_menu_item(
  p_menu_item_id uuid,
  p_name text,
  p_category text,
  p_price integer,
  p_vegetarian boolean default true
) returns public.canteen_menu_items
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_name text := btrim(coalesce(p_name, ''));
  v_category text := lower(btrim(coalesce(p_category, '')));
  v_item public.canteen_menu_items;
begin
  v_actor := private.require_hostel_manager();
  select * into v_item from public.canteen_menu_items where id = p_menu_item_id for update;
  if not found then raise exception 'NOT_FOUND: menu item not found'; end if;
  if char_length(v_name) < 2 or char_length(v_name) > 80 then raise exception 'VALIDATION: name'; end if;
  if v_category not in ('breakfast', 'meals', 'snacks', 'beverages') then raise exception 'VALIDATION: category'; end if;
  if p_price is null or p_price < 1 or p_price > 5000 then raise exception 'VALIDATION: price'; end if;

  update public.canteen_menu_items
     set name = v_name,
         category = v_category,
         price = p_price,
         vegetarian = coalesce(p_vegetarian, true),
         updated_at = now()
   where id = v_item.id
   returning * into v_item;

  perform private.write_audit(
    v_actor.id, 'canteen.menu.update', 'canteen_menu_item', v_item.id::text,
    format('Menu item updated: %s (₹%s)', v_item.name, v_item.price),
    jsonb_build_object('category', v_item.category, 'price', v_item.price, 'vegetarian', v_item.vegetarian)
  );
  return v_item;
end;
$$;

create or replace function public.canteen_set_menu_item_availability(
  p_menu_item_id uuid,
  p_available boolean
) returns public.canteen_menu_items
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_item public.canteen_menu_items;
begin
  v_actor := private.require_hostel_manager();
  select * into v_item from public.canteen_menu_items where id = p_menu_item_id for update;
  if not found then raise exception 'NOT_FOUND: menu item not found'; end if;
  if p_available is null then raise exception 'VALIDATION: available'; end if;

  update public.canteen_menu_items
     set available = p_available,
         updated_at = now()
   where id = v_item.id
   returning * into v_item;

  perform private.write_audit(
    v_actor.id, 'canteen.menu.availability', 'canteen_menu_item', v_item.id::text,
    format('%s marked %s', v_item.name, case when v_item.available then 'available' else 'unavailable' end),
    jsonb_build_object('available', v_item.available)
  );
  return v_item;
end;
$$;

-- ───────────────────────────── 6. print / xerox RPCs ─────────────────────────────
create or replace function public.print_submit_job(
  p_file_name text,
  p_pages integer,
  p_copies integer,
  p_color_mode text,
  p_sides text,
  p_notes text default '',
  p_job_id uuid default null
) returns public.print_jobs
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_file_name text := btrim(coalesce(p_file_name, ''));
  v_color text := lower(btrim(coalesce(p_color_mode, '')));
  v_sides text := lower(btrim(coalesce(p_sides, '')));
  v_notes text := btrim(coalesce(p_notes, ''));
  v_unit integer;
  v_total integer;
  v_hostel_id uuid;
  v_job public.print_jobs;
begin
  v_actor := private.require_actor();
  if char_length(v_file_name) < 3 or char_length(v_file_name) > 160 then raise exception 'VALIDATION: file_name'; end if;
  if p_pages is null or p_pages < 1 or p_pages > 500 then raise exception 'VALIDATION: pages'; end if;
  if p_copies is null or p_copies < 1 or p_copies > 50 then raise exception 'VALIDATION: copies'; end if;
  if v_color not in ('bw', 'color') then raise exception 'VALIDATION: color_mode'; end if;
  if v_sides not in ('single', 'double') then raise exception 'VALIDATION: sides'; end if;
  if char_length(v_notes) > 300 then raise exception 'VALIDATION: notes'; end if;

  v_unit := case when v_color = 'color' then 10 else 2 end;
  v_total := p_pages * p_copies * v_unit;

  if v_actor.role = 'student' then
    select s.hostel_id into v_hostel_id
      from public.students s
     where s.profile_id = v_actor.id and s.status = 'active'
     limit 1;
  end if;

  if p_job_id is not null and exists (select 1 from public.print_jobs where id = p_job_id) then
    raise exception 'VALIDATION: job_id';
  end if;

  insert into public.print_jobs
    (id, code, submitted_by, hostel_id, file_name, pages, copies, color_mode, sides, notes, unit_price, total, status)
  values (
    coalesce(p_job_id, gen_random_uuid()),
    'PR-' || lpad(nextval('public.print_job_code_seq'::regclass)::text, 4, '0'),
    v_actor.id, v_hostel_id, v_file_name, p_pages, p_copies, v_color, v_sides, v_notes, v_unit, v_total, 'submitted'
  )
  returning * into v_job;

  perform private.write_audit(
    v_actor.id, 'print.job.submit', 'print_job', v_job.id::text,
    format('Print job %s submitted by %s (%sp × %s, ₹%s)', v_job.code, v_actor.full_name, v_job.pages, v_job.copies, v_job.total),
    jsonb_build_object('code', v_job.code, 'total', v_job.total, 'pages', v_job.pages,
                       'copies', v_job.copies, 'hostelId', v_job.hostel_id)
  );
  return v_job;
end;
$$;

create or replace function public.print_update_job_status(
  p_job_id uuid,
  p_status text
) returns public.print_jobs
language plpgsql security definer set search_path = '' as $$
declare
  v_actor public.profiles;
  v_job public.print_jobs;
  v_target text := lower(btrim(coalesce(p_status, '')));
  v_from text;
  v_next text;
  v_manager boolean;
begin
  v_actor := private.require_actor();
  select * into v_job from public.print_jobs where id = p_job_id for update;
  if not found then raise exception 'NOT_FOUND: print job not found'; end if;
  v_from := v_job.status;
  v_manager := v_actor.role in ('super_admin', 'monitor');

  if v_target not in ('printing', 'ready', 'collected', 'cancelled') then
    raise exception 'VALIDATION: status';
  end if;

  if v_target = 'cancelled' then
    if not v_manager and v_job.submitted_by <> v_actor.id then
      raise exception 'FORBIDDEN: you cannot cancel this print job';
    end if;
    if v_from not in ('submitted', 'printing', 'ready') then
      raise exception 'INVALID_TRANSITION: print job cannot be cancelled while %', v_from;
    end if;
  else
    if not v_manager then
      raise exception 'FORBIDDEN: only the owner or an assistant monitor can update print jobs';
    end if;
    v_next := case v_from
      when 'submitted' then 'printing'
      when 'printing' then 'ready'
      when 'ready' then 'collected'
      else null
    end;
    if v_next is distinct from v_target then
      raise exception 'INVALID_TRANSITION: a print job cannot move from % to %', v_from, v_target;
    end if;
  end if;

  update public.print_jobs
     set status = v_target,
         updated_at = now(),
         status_updated_by = v_actor.id
   where id = v_job.id
   returning * into v_job;

  perform private.write_audit(
    v_actor.id, 'print.job.status', 'print_job', v_job.id::text,
    format('Print job %s: %s → %s', v_job.code, v_from, v_target),
    jsonb_build_object('jobId', v_job.id, 'code', v_job.code, 'from', v_from, 'to', v_target)
  );
  return v_job;
end;
$$;

-- ───────────────────────────── 7. grants ─────────────────────────────
revoke all on function public.canteen_place_order(jsonb, text, uuid) from public, anon;
revoke all on function public.canteen_update_order_status(uuid, text) from public, anon;
revoke all on function public.canteen_create_menu_item(text, text, integer, boolean, uuid) from public, anon;
revoke all on function public.canteen_update_menu_item(uuid, text, text, integer, boolean) from public, anon;
revoke all on function public.canteen_set_menu_item_availability(uuid, boolean) from public, anon;
revoke all on function public.print_submit_job(text, integer, integer, text, text, text, uuid) from public, anon;
revoke all on function public.print_update_job_status(uuid, text) from public, anon;

grant execute on function public.canteen_place_order(jsonb, text, uuid) to authenticated;
grant execute on function public.canteen_update_order_status(uuid, text) to authenticated;
grant execute on function public.canteen_create_menu_item(text, text, integer, boolean, uuid) to authenticated;
grant execute on function public.canteen_update_menu_item(uuid, text, text, integer, boolean) to authenticated;
grant execute on function public.canteen_set_menu_item_availability(uuid, boolean) to authenticated;
grant execute on function public.print_submit_job(text, integer, integer, text, text, text, uuid) to authenticated;
grant execute on function public.print_update_job_status(uuid, text) to authenticated;
