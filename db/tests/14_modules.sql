-- 14_modules.sql — unified campus modules: Canteen + Print/Xerox.
-- Covers schema/RLS/grants, default menu, server-computed totals and codes,
-- validation failures, status transition + cancel rules, and audit trail.
\set ON_ERROR_STOP on
begin;

-- ───────────────────────────── fixtures (as postgres) ─────────────────────────────
insert into public.institutions (id, name, short_name, timezone) values
  ('e1000000-0000-0000-0000-000000000001', 'Modules Institute', 'MODI', 'Asia/Kolkata');
insert into public.campuses (id, institution_id, name) values
  ('e1000000-0000-0000-0000-000000000011', 'e1000000-0000-0000-0000-000000000001', 'Main Campus');
insert into public.departments (id, institution_id, code, name) values
  ('e1000000-0000-0000-0000-000000000021', 'e1000000-0000-0000-0000-000000000001', 'CSE', 'Computer Science');
insert into public.hostels (id, campus_id, name, code, hostel_type, capacity) values
  ('e1000000-0000-0000-0000-000000000031', 'e1000000-0000-0000-0000-000000000011', 'Modules Hostel', 'MODH', 'boys', 100);
insert into public.profiles (id, role, full_name, email, status) values
  ('e1000000-0000-0000-0000-000000000101', 'super_admin', 'Owner Modules', 'owner@modules.test', 'active'),
  ('e1000000-0000-0000-0000-000000000102', 'monitor', 'Monitor Modules', 'monitor@modules.test', 'active'),
  ('e1000000-0000-0000-0000-000000000103', 'warden', 'Warden Modules', 'warden@modules.test', 'active'),
  ('e1000000-0000-0000-0000-000000000104', 'student', 'Student One Modules', 'student1@modules.test', 'active'),
  ('e1000000-0000-0000-0000-000000000105', 'student', 'Student Two Modules', 'student2@modules.test', 'active');
insert into public.students (id, profile_id, roll_no, department_id, academic_year, hostel_id, status) values
  ('e1000000-0000-0000-0000-000000000301', 'e1000000-0000-0000-0000-000000000104', 'MOD-001',
   'e1000000-0000-0000-0000-000000000021', 2, 'e1000000-0000-0000-0000-000000000031', 'active'),
  ('e1000000-0000-0000-0000-000000000302', 'e1000000-0000-0000-0000-000000000105', 'MOD-002',
   'e1000000-0000-0000-0000-000000000021', 1, 'e1000000-0000-0000-0000-000000000031', 'active');

-- ───────────────────────────── schema + privileges ─────────────────────────────
do $$
declare
  v_table text;
begin
  foreach v_table in array array['canteen_menu_items', 'canteen_orders', 'print_jobs'] loop
    if not exists (
      select 1 from information_schema.tables
       where table_schema = 'public' and table_name = v_table
    ) then
      raise exception 'ASSERT FAILED: table % missing', v_table;
    end if;
    if not (select relrowsecurity from pg_class where oid = format('public.%I', v_table)::regclass) then
      raise exception 'ASSERT FAILED: % RLS not enabled', v_table;
    end if;
    if not has_table_privilege('authenticated', format('public.%I', v_table), 'SELECT') then
      raise exception 'ASSERT FAILED: authenticated lacks select on %', v_table;
    end if;
    if has_table_privilege('authenticated', format('public.%I', v_table), 'INSERT')
       or has_table_privilege('authenticated', format('public.%I', v_table), 'UPDATE')
       or has_table_privilege('authenticated', format('public.%I', v_table), 'DELETE') then
      raise exception 'ASSERT FAILED: authenticated has direct write on %', v_table;
    end if;
    if has_table_privilege('anon', format('public.%I', v_table), 'SELECT') then
      raise exception 'ASSERT FAILED: anon has select on %', v_table;
    end if;
  end loop;

  if has_sequence_privilege('authenticated', 'public.canteen_order_code_seq', 'USAGE')
     or has_sequence_privilege('authenticated', 'public.print_job_code_seq', 'USAGE') then
    raise exception 'ASSERT FAILED: authenticated can use module code sequences';
  end if;

  if has_function_privilege('anon', 'public.canteen_place_order(jsonb, text, uuid)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: anon can execute canteen_place_order';
  end if;
  if has_function_privilege('anon', 'public.print_submit_job(text, integer, integer, text, text, text, uuid)', 'EXECUTE') then
    raise exception 'ASSERT FAILED: anon can execute print_submit_job';
  end if;
  foreach v_table in array array[
    'public.canteen_place_order(jsonb, text, uuid)',
    'public.canteen_update_order_status(uuid, text)',
    'public.canteen_create_menu_item(text, text, integer, boolean, uuid)',
    'public.canteen_update_menu_item(uuid, text, text, integer, boolean)',
    'public.canteen_set_menu_item_availability(uuid, boolean)',
    'public.print_submit_job(text, integer, integer, text, text, text, uuid)',
    'public.print_update_job_status(uuid, text)'
  ] loop
    if not has_function_privilege('authenticated', v_table, 'EXECUTE') then
      raise exception 'ASSERT FAILED: authenticated cannot execute %', v_table;
    end if;
  end loop;

  if (select count(*) from public.canteen_menu_items) <> 12 then
    raise exception 'ASSERT FAILED: expected 12 default menu items';
  end if;
  if (select available from public.canteen_menu_items where id = 'c1000000-0000-0000-0000-000000000012') is not false then
    raise exception 'ASSERT FAILED: Chocolate Brownie should start unavailable';
  end if;
end $$;

-- ───────────────────────────── anon denied ─────────────────────────────
set local role anon;
select tests.expect_error(
  $$select public.canteen_place_order('[{"menuItemId":"c1000000-0000-0000-0000-000000000001","quantity":1}]'::jsonb)$$,
  'permission denied');
select tests.expect_error(
  $$select public.print_submit_job('anon.pdf', 1, 1, 'bw', 'single')$$,
  'permission denied');
select tests.expect_error($$select public.canteen_create_menu_item('Anon Item', 'snacks', 10)$$, 'permission denied');
reset role;

-- ───────────────────────────── menu readable by authenticated users ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000104', false); -- student1
select tests.assert_true(
  (select count(*) from public.canteen_menu_items) = 12,
  'signed-in student reads the default menu');
select tests.expect_error(
  $$insert into public.canteen_menu_items (name, category, price) values ('Direct Item', 'snacks', 10)$$,
  'permission denied');
reset role;

-- ───────────────────────────── canteen: place order ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000104', false); -- student1
with placed as (
  select public.canteen_place_order(
    '[{"menuItemId":"c1000000-0000-0000-0000-000000000001","quantity":2},
      {"menuItemId":"c1000000-0000-0000-0000-000000000004","quantity":1,"price":1}]'::jsonb,
    '  Less spicy  ',
    'e2000000-0000-0000-0000-000000000001'::uuid) as o
)
select tests.assert_true(
  (select (o).id = 'e2000000-0000-0000-0000-000000000001'::uuid
      and (o).code = 'CQ-1001'
      and (o).total = 130
      and (o).status = 'placed'
      and (o).ordered_by = 'e1000000-0000-0000-0000-000000000104'::uuid
      and (o).hostel_id = 'e1000000-0000-0000-0000-000000000031'::uuid
      and (o).note = 'Less spicy'
      and (o).lines -> 0 ->> 'name' = 'Idli (2 pcs) with Sambar'
      and ((o).lines -> 0 ->> 'price')::int = 30
      and ((o).lines -> 0 ->> 'quantity')::int = 2
      and ((o).lines -> 1 ->> 'price')::int = 70
      from placed),
  'student places order: server totals/code/hostel/trimmed note, client price ignored');

-- Validation failures (all must raise VALIDATION and not consume sequence values).
select tests.expect_error(
  $$select public.canteen_place_order(
    '[{"menuItemId":"c1000000-0000-0000-0000-000000000012","quantity":1}]'::jsonb)$$,
  'VALIDATION');
select tests.expect_error(
  $$select public.canteen_place_order(
    '[{"menuItemId":"f0000000-0000-0000-0000-000000000001","quantity":1}]'::jsonb)$$,
  'VALIDATION');
select tests.expect_error(
  $$select public.canteen_place_order(
    '[{"menuItemId":"c1000000-0000-0000-0000-000000000001","quantity":1},
      {"menuItemId":"c1000000-0000-0000-0000-000000000001","quantity":2}]'::jsonb)$$,
  'VALIDATION');
select tests.expect_error(
  $$select public.canteen_place_order(
    '[{"menuItemId":"c1000000-0000-0000-0000-000000000001","quantity":0}]'::jsonb)$$,
  'VALIDATION');
select tests.expect_error(
  $$select public.canteen_place_order(
    '[{"menuItemId":"c1000000-0000-0000-0000-000000000001","quantity":21}]'::jsonb)$$,
  'VALIDATION');
select tests.expect_error(
  $$select public.canteen_place_order(
    '[{"menuItemId":"c1000000-0000-0000-0000-000000000001","quantity":"lots"}]'::jsonb)$$,
  'VALIDATION');
select tests.expect_error($$select public.canteen_place_order('[]'::jsonb)$$, 'VALIDATION');
select tests.expect_error(
  $$select public.canteen_place_order(
    '[{"menuItemId":"c1000000-0000-0000-0000-000000000001","quantity":1}]'::jsonb,
    repeat('x', 301))$$,
  'VALIDATION');
select tests.expect_error(
  $$select public.canteen_place_order(
    '[{"menuItemId":"c1000000-0000-0000-0000-000000000001","quantity":1}]'::jsonb,
    '', 'e2000000-0000-0000-0000-000000000001'::uuid)$$,
  'VALIDATION');
reset role;

-- owner places order (no hostel derived)
set local role authenticated;
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000101', false); -- owner
with placed as (
  select public.canteen_place_order(
    '[{"menuItemId":"c1000000-0000-0000-0000-000000000009","quantity":3}]'::jsonb,
    '',
    'e2000000-0000-0000-0000-000000000002'::uuid) as o
)
select tests.assert_true(
  (select (o).code = 'CQ-1002' and (o).total = 36 and (o).hostel_id is null
      and (o).note = '' from placed),
  'owner places order: next code, total 36, no hostel');
reset role;

-- ───────────────────────────── canteen: status flow + cancel rules ─────────────────────────────
-- student cannot advance; other student cannot cancel
set local role authenticated;
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000105', false); -- student2
select tests.expect_error(
  $$select public.canteen_update_order_status('e2000000-0000-0000-0000-000000000001', 'preparing')$$,
  'FORBIDDEN');
select tests.expect_error(
  $$select public.canteen_update_order_status('e2000000-0000-0000-0000-000000000001', 'cancelled')$$,
  'FORBIDDEN');
reset role;

-- monitor advances order1 to preparing; invalid transitions rejected
set local role authenticated;
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000102', false); -- monitor
with moved as (
  select public.canteen_update_order_status('e2000000-0000-0000-0000-000000000001', 'preparing') as o
)
select tests.assert_true(
  (select (o).status = 'preparing'
      and (o).status_updated_by = 'e1000000-0000-0000-0000-000000000102'::uuid
      from moved),
  'monitor advances order placed -> preparing');
select tests.expect_error(
  $$select public.canteen_update_order_status('e2000000-0000-0000-0000-000000000001', 'completed')$$,
  'INVALID_TRANSITION');
select tests.expect_error(
  $$select public.canteen_update_order_status('e2000000-0000-0000-0000-000000000001', 'placed')$$,
  'VALIDATION');
select tests.expect_error(
  $$select public.canteen_update_order_status('e2000000-0000-0000-0000-000000000001', 'bogus')$$,
  'VALIDATION');
reset role;

-- order owner cancels while preparing
set local role authenticated;
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000104', false); -- student1
with cancelled as (
  select public.canteen_update_order_status('e2000000-0000-0000-0000-000000000001', 'cancelled') as o
)
select tests.assert_true(
  (select (o).status = 'cancelled'
      and (o).status_updated_by = 'e1000000-0000-0000-0000-000000000104'::uuid
      from cancelled),
  'order owner cancels an active order');
reset role;

-- cancelled is terminal
set local role authenticated;
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000102', false); -- monitor
select tests.expect_error(
  $$select public.canteen_update_order_status('e2000000-0000-0000-0000-000000000001', 'completed')$$,
  'INVALID_TRANSITION');
select tests.expect_error(
  $$select public.canteen_update_order_status('e2000000-0000-0000-0000-000000000001', 'cancelled')$$,
  'INVALID_TRANSITION');
reset role;

-- full flow on owner's order: monitor preparing, monitor ready, owner completed
set local role authenticated;
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000102', false); -- monitor
select tests.assert_true(
  (public.canteen_update_order_status('e2000000-0000-0000-0000-000000000002', 'preparing')).status = 'preparing',
  'monitor advances order placed -> preparing');
select tests.assert_true(
  (public.canteen_update_order_status('e2000000-0000-0000-0000-000000000002', 'ready')).status = 'ready',
  'monitor advances order preparing -> ready');
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000101', false); -- owner
select tests.assert_true(
  (public.canteen_update_order_status('e2000000-0000-0000-0000-000000000002', 'completed')).status = 'completed',
  'owner advances order ready -> completed');
select tests.expect_error(
  $$select public.canteen_update_order_status('e2000000-0000-0000-0000-000000000002', 'cancelled')$$,
  'INVALID_TRANSITION');
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000103', false); -- warden
select tests.expect_error(
  $$select public.canteen_update_order_status('e2000000-0000-0000-0000-000000000002', 'completed')$$,
  'FORBIDDEN');
reset role;

-- ───────────────────────────── canteen: menu management ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000102', false); -- monitor
with created as (
  select public.canteen_create_menu_item(
    'Paneer Roll', 'snacks', 60, true,
    'e3000000-0000-0000-0000-000000000001'::uuid) as m
)
select tests.assert_true(
  (select (m).id = 'e3000000-0000-0000-0000-000000000001'::uuid
      and (m).name = 'Paneer Roll' and (m).category = 'snacks' and (m).price = 60
      and (m).vegetarian = true and (m).available = true from created),
  'monitor creates menu item with client id');
select tests.expect_error(
  $$select public.canteen_create_menu_item('Paneer Roll', 'snacks', 60, true,
      'e3000000-0000-0000-0000-000000000001'::uuid)$$,
  'VALIDATION');
select tests.expect_error(
  $$select public.canteen_create_menu_item('Bad Category', 'dessert', 60)$$,
  'VALIDATION');
select tests.expect_error(
  $$select public.canteen_create_menu_item('Zero Price', 'snacks', 0)$$,
  'VALIDATION');
select tests.expect_error(
  $$select public.canteen_create_menu_item('A', 'snacks', 10)$$,
  'VALIDATION');

with updated as (
  select public.canteen_update_menu_item(
    'e3000000-0000-0000-0000-000000000001'::uuid, 'Paneer Kathi Roll', 'meals', 75, false) as m
)
select tests.assert_true(
  (select (m).name = 'Paneer Kathi Roll' and (m).category = 'meals' and (m).price = 75
      and (m).vegetarian = false from updated),
  'monitor updates menu item');

select tests.assert_true(
  (public.canteen_set_menu_item_availability('e3000000-0000-0000-0000-000000000001', false)).available = false,
  'monitor marks menu item unavailable');
select tests.expect_error(
  $$select public.canteen_update_menu_item('f0000000-0000-0000-0000-000000000009'::uuid, 'Ghost', 'snacks', 10)$$,
  'NOT_FOUND');
select tests.expect_error(
  $$select public.canteen_set_menu_item_availability('f0000000-0000-0000-0000-000000000009'::uuid, true)$$,
  'NOT_FOUND');
reset role;

-- non-managers cannot manage menu
set local role authenticated;
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000104', false); -- student1
select tests.expect_error($$select public.canteen_create_menu_item('Student Item', 'snacks', 10)$$, 'FORBIDDEN');
select tests.expect_error(
  $$select public.canteen_update_menu_item('e3000000-0000-0000-0000-000000000001'::uuid, 'Hacked', 'snacks', 1)$$,
  'FORBIDDEN');
select tests.expect_error(
  $$select public.canteen_set_menu_item_availability('e3000000-0000-0000-0000-000000000001'::uuid, true)$$,
  'FORBIDDEN');
-- ordering an unavailable item fails
select tests.expect_error(
  $$select public.canteen_place_order(
    '[{"menuItemId":"e3000000-0000-0000-0000-000000000001","quantity":1}]'::jsonb)$$,
  'VALIDATION');
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000103', false); -- warden
select tests.expect_error(
  $$select public.canteen_set_menu_item_availability('e3000000-0000-0000-0000-000000000001'::uuid, true)$$,
  'FORBIDDEN');
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000103', false);
-- other users see only own orders: student1 placed 1, student2 0
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000105', false); -- student2
select tests.assert_true(
  (select count(*) from public.canteen_orders) = 0,
  'student2 sees no other canteen orders');
select tests.expect_error(
  $$insert into public.canteen_orders (code, ordered_by, lines, total)
    values ('CQ-9999', 'e1000000-0000-0000-0000-000000000105', '[]'::jsonb, 10)$$,
  'permission denied');
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000103', false); -- warden
select tests.assert_true(
  (select count(*) from public.canteen_orders) = 0,
  'warden sees no canteen orders');
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000104', false); -- student1
select tests.assert_true(
  (select count(*) from public.canteen_orders) = 1
  and (select count(*) from public.canteen_orders where ordered_by <> 'e1000000-0000-0000-0000-000000000104'::uuid) = 0,
  'student1 sees only own canteen order');
select tests.assert_true(
  (select count(*) from public.canteen_menu_items) = 13,
  'student sees newly created menu item');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000102', false); -- monitor
select tests.assert_true(
  (select count(*) from public.canteen_orders) = 2,
  'monitor sees all canteen orders');
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000101', false); -- owner
select tests.assert_true(
  (select count(*) from public.canteen_orders) = 2,
  'owner sees all canteen orders');
reset role;

-- ───────────────────────────── print / xerox: submit ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000104', false); -- student1
with submitted as (
  select public.print_submit_job(
    '  lab-record.pdf  ', 5, 3, 'bw', 'single', '  duplex if possible  ',
    'e4000000-0000-0000-0000-000000000001'::uuid) as j
)
select tests.assert_true(
  (select (j).id = 'e4000000-0000-0000-0000-000000000001'::uuid
      and (j).code = 'PR-1001'
      and (j).file_name = 'lab-record.pdf'
      and (j).pages = 5 and (j).copies = 3
      and (j).color_mode = 'bw' and (j).sides = 'single'
      and (j).unit_price = 2 and (j).total = 30
      and (j).status = 'submitted'
      and (j).submitted_by = 'e1000000-0000-0000-0000-000000000104'::uuid
      and (j).hostel_id = 'e1000000-0000-0000-0000-000000000031'::uuid
      and (j).notes = 'duplex if possible'
      from submitted),
  'student submits B&W print job: code, hostels, unit price 2, total 30');

select tests.expect_error(
  $$select public.print_submit_job('x', 1, 1, 'bw', 'single')$$, 'VALIDATION');
select tests.expect_error(
  $$select public.print_submit_job('doc.pdf', 0, 1, 'bw', 'single')$$, 'VALIDATION');
select tests.expect_error(
  $$select public.print_submit_job('doc.pdf', 501, 1, 'bw', 'single')$$, 'VALIDATION');
select tests.expect_error(
  $$select public.print_submit_job('doc.pdf', 1, 0, 'bw', 'single')$$, 'VALIDATION');
select tests.expect_error(
  $$select public.print_submit_job('doc.pdf', 1, 51, 'bw', 'single')$$, 'VALIDATION');
select tests.expect_error(
  $$select public.print_submit_job('doc.pdf', 1, 1, 'rgb', 'single')$$, 'VALIDATION');
select tests.expect_error(
  $$select public.print_submit_job('doc.pdf', 1, 1, 'bw', 'triple')$$, 'VALIDATION');
select tests.expect_error(
  $$select public.print_submit_job('doc.pdf', 1, 1, 'bw', 'single', repeat('x', 301))$$, 'VALIDATION');
select tests.expect_error(
  $$select public.print_submit_job('doc.pdf', 1, 1, 'bw', 'single', '',
      'e4000000-0000-0000-0000-000000000001'::uuid)$$, 'VALIDATION');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000101', false); -- owner
with submitted as (
  select public.print_submit_job(
    'poster.pptx', 2, 2, 'color', 'double', '',
    'e4000000-0000-0000-0000-000000000002'::uuid) as j
)
select tests.assert_true(
  (select (j).code = 'PR-1002' and (j).unit_price = 10 and (j).total = 40
      and (j).hostel_id is null from submitted),
  'owner submits color print job: unit 10, total 40, no hostel');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000105', false); -- student2
with submitted as (
  select public.print_submit_job(
    'notes.txt', 1, 1, 'bw', 'single', '',
    'e4000000-0000-0000-0000-000000000003'::uuid) as j
)
select tests.assert_true(
  (select (j).code = 'PR-1003' and (j).total = 2 from submitted),
  'student2 submits single page B&W job: total 2');
reset role;

-- ───────────────────────────── print: status flow + cancel rules ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000105', false); -- student2
select tests.expect_error(
  $$select public.print_update_job_status('e4000000-0000-0000-0000-000000000001', 'cancelled')$$,
  'FORBIDDEN');
select tests.expect_error(
  $$select public.print_update_job_status('e4000000-0000-0000-0000-000000000001', 'printing')$$,
  'FORBIDDEN');
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000104', false); -- student1
select tests.assert_true(
  (public.print_update_job_status('e4000000-0000-0000-0000-000000000001', 'cancelled')).status = 'cancelled',
  'job owner cancels own submitted job');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000102', false); -- monitor
select tests.expect_error(
  $$select public.print_update_job_status('e4000000-0000-0000-0000-000000000001', 'printing')$$,
  'INVALID_TRANSITION');
select tests.expect_error(
  $$select public.print_update_job_status('e4000000-0000-0000-0000-000000000002', 'ready')$$,
  'INVALID_TRANSITION');
select tests.expect_error(
  $$select public.print_update_job_status('e4000000-0000-0000-0000-000000000002', 'bogus')$$,
  'VALIDATION');
with moved as (
  select public.print_update_job_status('e4000000-0000-0000-0000-000000000002', 'printing') as j
)
select tests.assert_true(
  (select (j).status = 'printing'
      and (j).status_updated_by = 'e1000000-0000-0000-0000-000000000102'::uuid from moved),
  'monitor advances print job submitted -> printing');
select tests.assert_true(
  (public.print_update_job_status('e4000000-0000-0000-0000-000000000002', 'ready')).status = 'ready',
  'monitor advances print job printing -> ready');
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000101', false); -- owner
select tests.assert_true(
  (public.print_update_job_status('e4000000-0000-0000-0000-000000000002', 'collected')).status = 'collected',
  'owner advances print job ready -> collected');
select tests.expect_error(
  $$select public.print_update_job_status('e4000000-0000-0000-0000-000000000002', 'cancelled')$$,
  'INVALID_TRANSITION');
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000103', false); -- warden
select tests.expect_error(
  $$select public.print_update_job_status('e4000000-0000-0000-0000-000000000003', 'printing')$$,
  'FORBIDDEN');
reset role;

-- student2 cancels own job
set local role authenticated;
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000105', false); -- student2
select tests.assert_true(
  (public.print_update_job_status('e4000000-0000-0000-0000-000000000003', 'cancelled')).status = 'cancelled',
  'student2 cancels own print job');
reset role;

-- ───────────────────────────── print RLS ─────────────────────────────
set local role authenticated;
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000104', false); -- student1
select tests.assert_true(
  (select count(*) from public.print_jobs) = 1
  and (select count(*) from public.print_jobs where submitted_by <> 'e1000000-0000-0000-0000-000000000104'::uuid) = 0,
  'student1 sees only own print jobs');
select tests.expect_error(
  $$insert into public.print_jobs (code, submitted_by, file_name, pages, copies, color_mode, sides, unit_price, total)
    values ('PR-9999', 'e1000000-0000-0000-0000-000000000104', 'x.pdf', 1, 1, 'bw', 'single', 2, 2)$$,
  'permission denied');
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000105', false); -- student2
select tests.assert_true(
  (select count(*) from public.print_jobs) = 1
  and (select count(*) from public.print_jobs where submitted_by <> 'e1000000-0000-0000-0000-000000000105'::uuid) = 0,
  'student2 sees only own print jobs');
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000103', false); -- warden
select tests.assert_true(
  (select count(*) from public.print_jobs) = 0,
  'warden sees no print jobs');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000102', false); -- monitor
select tests.assert_true(
  (select count(*) from public.print_jobs) = 3,
  'monitor sees all print jobs');
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000101', false); -- owner
select tests.assert_true(
  (select count(*) from public.print_jobs) = 3,
  'owner sees all print jobs');
reset role;

-- ───────────────────────────── audit trail ─────────────────────────────
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs where action = 'canteen.order.place'),
  'canteen.order.place audited');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs where action = 'canteen.order_status'),
  'canteen.order_status audited');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs where action = 'canteen.menu.create'),
  'canteen.menu.create audited');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs where action = 'canteen.menu.update'),
  'canteen.menu.update audited');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs where action = 'canteen.menu.availability'),
  'canteen.menu.availability audited');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs where action = 'print.job.submit'),
  'print.job.submit audited');
select tests.assert_true(
  exists (select 1 from public.administrative_audit_logs where action = 'print.job.status'),
  'print.job.status audited');

rollback;
\echo 'PASS 14_modules.sql (canteen + print schema/RLS/RPC/validation/audit)'
