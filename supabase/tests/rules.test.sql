-- Database rule tests. Run with supabase/tests/run.sh (needs a local PostgreSQL). Any failed check raises an error.
create schema t;
create function t.as_user(u uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u::text, true); execute 'set local role authenticated'; end $$;
create function t.fails(sql text, u uuid, needle text) returns void language plpgsql as $$
declare msg text;
begin
  begin
    perform t.as_user(u); execute sql; msg := null;
  exception when others then msg := sqlerrm; end;
  execute 'reset role';
  if msg is null then raise exception 'EXPECTED FAILURE but it succeeded: %', sql; end if;
  if needle is not null and msg not ilike '%' || needle || '%' then raise exception 'wrong error for [%]: got "%", wanted "%"', sql, msg, needle; end if;
end $$;
create function t.eq(label text, got anyelement, want anyelement) returns void language plpgsql as $$
begin if got is distinct from want then raise exception 'FAIL %: got %, wanted %', label, got, want; end if; raise notice 'ok  %', label; end $$;

grant usage on schema t to public;

-- people: two stalls, two students
insert into auth.users (id, email, raw_user_meta_data) values
 ('a0000000-0000-0000-0000-00000000000a', 'a@v.my', '{"role":"vendor","full_name":"Owner A","business_name":"Stall A","phone":"011","whatsapp":"011"}'),
 ('b0000000-0000-0000-0000-00000000000b', 'b@v.my', '{"role":"vendor","full_name":"Owner B","business_name":"Stall B"}'),
 ('51000000-0000-0000-0000-000000000001', 's1@s.my', '{"role":"customer","full_name":"Student One","phone":"012"}'),
 ('52000000-0000-0000-0000-000000000002', 's2@s.my', '{"role":"customer","full_name":"Student Two","phone":"013"}');
select t.eq('profiles created by trigger', (select count(*) from profiles), 4::bigint);
select t.eq('vendor rows only for vendors', (select count(*) from vendors), 2::bigint);

-- stall A: chicken stock 5 (alert at 2), one dish using 2 chicken
insert into inventory_items (vendor_id, name, kind, unit, quantity, reorder_level) select id, 'Chicken', 'ingredient', 'kg', 5, 2 from vendors where name = 'Stall A';
insert into menu_items (vendor_id, name, category, price) select id, 'Chicken rice', 'Rice', 6.00 from vendors where name = 'Stall A';
insert into menu_item_ingredients select m.id, i.id, 2 from menu_items m, inventory_items i where m.name = 'Chicken rice' and i.name = 'Chicken';
update vendors set offers_delivery = true, delivery_zones = '[{"name":"KTDI","fee":1,"minutes":5}]', prep_minutes = 20 where name = 'Stall A';

create temp table ctx as select (select id from vendors where name='Stall A') va, (select id from vendors where name='Stall B') vb, (select id from menu_items where name='Chicken rice') mi;
grant all on ctx to authenticated;

-- ---- ordering ----
do $$
declare s1 uuid := '51000000-0000-0000-0000-000000000001'; o uuid; o2 uuid; code text; c record; n int;
begin
  perform t.as_user(s1);
  o := public.place_order((select va from ctx), jsonb_build_array(jsonb_build_object('menu_item_id',(select mi from ctx),'quantity',1)), 'Cash on pickup', 'less spicy');
  execute 'reset role';
  select * into c from orders where id = o;
  perform t.eq('order total', c.total, 6.00::numeric);
  perform t.eq('collection code shape', c.collection_code ~ '^[A-HJKMNP-Z2-9]{4}$', true);
  perform t.eq('vendor told about new order', (select count(*) from notifications where user_id='a0000000-0000-0000-0000-00000000000a' and kind='new_order'), 1::bigint);
  perform t.eq('new-order text has the code', (select body like '%'||c.collection_code||'%' from notifications where kind='new_order'), true);

  -- accounts stay separate: a business account cannot order, and cannot read the student's data
  perform t.fails($q$select public.place_order((select va from ctx), '[]'::jsonb, 'Cash on pickup')$q$, 'a0000000-0000-0000-0000-00000000000a', 'Only customer accounts');
  perform t.fails($q$select public.place_order((select va from ctx), '[{"menu_item_id":"00000000-0000-0000-0000-000000000000","quantity":1}]'::jsonb, 'Cash on pickup')$q$, '51000000-0000-0000-0000-000000000001', 'no longer on the menu');
  perform t.fails($q$update profiles set role = 'vendor' where id = '51000000-0000-0000-0000-000000000001'$q$, s1, 'row-level security');
  perform t.as_user(s1); update orders set total = 0.01, payment_status = 'paid'; get diagnostics n = row_count; execute 'reset role';
  perform t.eq('student cannot edit an order directly', n, 0);
  perform t.as_user('52000000-0000-0000-0000-000000000002');
  perform t.eq('other student sees no orders', (select count(*) from orders), 0::bigint);
  execute 'reset role'; perform t.as_user('b0000000-0000-0000-0000-00000000000b');
  perform t.eq('other stall sees no orders', (select count(*) from orders), 0::bigint);
  execute 'reset role';
  perform t.fails(format($q$select public.set_order_status(%L, 'Confirmed')$q$, o), 'b0000000-0000-0000-0000-00000000000b', 'Order not found');
  perform t.fails(format($q$select public.set_order_status(%L, 'Confirmed')$q$, o), s1, 'Order not found');

  -- stock rule
  perform t.as_user('a0000000-0000-0000-0000-00000000000a'); perform public.set_order_status(o, 'Confirmed'); execute 'reset role';
  perform t.eq('stock deducted on confirm', (select quantity from inventory_items where name='Chicken'), 3::numeric);
  perform t.eq('no low-stock alert at 3', (select count(*) from notifications where kind='low_stock'), 0::bigint);
  perform t.eq('student told: confirmed', (select count(*) from notifications where user_id=s1 and kind='order_confirmed'), 1::bigint);
  perform t.as_user('a0000000-0000-0000-0000-00000000000a'); perform public.set_order_status(o, 'Preparing'); perform public.set_order_status(o, 'Completed'); execute 'reset role';
  perform t.eq('completing does not deduct twice', (select quantity from inventory_items where name='Chicken'), 3::numeric);

  perform t.as_user(s1);
  o2 := public.place_order((select va from ctx), jsonb_build_array(jsonb_build_object('menu_item_id',(select mi from ctx),'quantity',1)), 'DuitNow QR');
  execute 'reset role';
  perform t.as_user('a0000000-0000-0000-0000-00000000000a'); perform public.set_order_status(o2, 'Confirmed'); execute 'reset role';
  perform t.eq('stock now 1', (select quantity from inventory_items where name='Chicken'), 1::numeric);
  perform t.eq('low-stock alert sent once', (select count(*) from notifications where kind='low_stock'), 1::bigint);
  perform t.as_user('a0000000-0000-0000-0000-00000000000a'); perform public.set_order_status(o2, 'Cancelled'); execute 'reset role';
  perform t.eq('cancel returns stock', (select quantity from inventory_items where name='Chicken'), 3::numeric);
  perform t.eq('student told: cancelled', (select count(*) from notifications where user_id=s1 and kind='order_cancelled'), 1::bigint);

  -- payment: students can claim, only the stall marks paid
  perform t.as_user(s1);
  o2 := public.place_order((select va from ctx), jsonb_build_array(jsonb_build_object('menu_item_id',(select mi from ctx),'quantity',1)), 'DuitNow QR');
  perform public.claim_payment(o2, 'REF1', '51000000-0000-0000-0000-000000000001/x.jpg'); execute 'reset role';
  perform t.eq('claim does not mark paid', (select payment_status from orders where id=o2), 'unpaid');
  perform t.eq('vendor told about claim', (select count(*) from notifications where kind='payment_sent' and body like '%receipt attached%'), 1::bigint);
  perform t.fails(format($q$select public.confirm_payment(%L, 'DuitNow QR', 'x')$q$, o2), s1, null);
  perform t.as_user('a0000000-0000-0000-0000-00000000000a'); perform public.confirm_payment(o2, 'DuitNow QR', 'BANK1'); execute 'reset role';
  perform t.eq('vendor marks paid', (select payment_status from orders where id=o2), 'paid');
  perform t.eq('student told: payment confirmed', (select count(*) from notifications where user_id=s1 and kind='payment_confirmed'), 1::bigint);

  -- ready notification differs for delivery
  perform t.as_user(s1);
  o2 := public.place_order((select va from ctx), jsonb_build_array(jsonb_build_object('menu_item_id',(select mi from ctx),'quantity',1)), 'Cash on pickup', '', 'delivery', 'Block B, 214', 'KTDI');
  execute 'reset role';
  perform t.eq('delivery fee from zone', (select total from orders where id=o2), 7.00::numeric);
  perform t.as_user('a0000000-0000-0000-0000-00000000000a'); perform public.set_order_status(o2, 'Confirmed'); perform public.set_order_status(o2, 'Ready for Pickup'); execute 'reset role';
  perform t.eq('delivery ready message', (select count(*) from notifications where title = 'Your order is on the way'), 1::bigint);
  perform t.fails($q$select public.place_order((select va from ctx), '[{"menu_item_id":"x","quantity":1}]'::jsonb, 'Cash on pickup', '', 'delivery', 'Block B', 'MARS')$q$, s1, null);

  perform t.fails(format($q$select public.place_order(%L, jsonb_build_array(jsonb_build_object('menu_item_id',%L,'quantity',1)), 'Cash on pickup')$q$, (select va from ctx), (select mi from ctx)), s1, 'sold out');
  update inventory_items set quantity = 100;

  -- scheduled pickup
  perform t.fails($q$select public.place_order((select va from ctx), jsonb_build_array(jsonb_build_object('menu_item_id',(select mi from ctx),'quantity',1)), 'Cash on pickup', '', 'pickup', '', '', now() - interval '5 minutes')$q$, s1, 'at least');
  perform t.fails($q$select public.place_order((select va from ctx), jsonb_build_array(jsonb_build_object('menu_item_id',(select mi from ctx),'quantity',1)), 'Cash on pickup', '', 'pickup', '', '', now() + interval '3 days')$q$, s1, '36 hours');
  perform t.fails($q$select public.place_order((select va from ctx), jsonb_build_array(jsonb_build_object('menu_item_id',(select mi from ctx),'quantity',1)), 'Cash on pickup', '', 'delivery', 'Block B, 214', 'KTDI', now() + interval '1 hour')$q$, s1, 'only available for pickup');
  perform t.as_user(s1);
  o2 := public.place_order((select va from ctx), jsonb_build_array(jsonb_build_object('menu_item_id',(select mi from ctx),'quantity',1)), 'Cash on pickup', '', 'pickup', '', '', now() + interval '2 hours');
  execute 'reset role';
  perform t.eq('scheduled time stored', (select scheduled_for is not null from orders where id=o2), true);

  -- collection codes stay unique
  perform t.as_user(s1);
  for n in 1..60 loop
    perform public.place_order((select va from ctx), jsonb_build_array(jsonb_build_object('menu_item_id',(select mi from ctx),'quantity',1)), 'Cash on pickup');
  end loop;
  execute 'reset role';
  perform t.eq('collection codes unique', (select count(distinct collection_code) from orders), (select count(*) from orders));
end $$;

-- ---- notifications privacy ----
do $$
declare s1 uuid := '51000000-0000-0000-0000-000000000001';
begin
  perform t.as_user('52000000-0000-0000-0000-000000000002');
  perform t.eq('student two sees none of student one''s notifications', (select count(*) from notifications), 0::bigint);
  execute 'reset role';
  perform t.fails($q$update notifications set title = 'hacked'$q$, s1, 'permission denied');
  perform t.fails($q$insert into notifications (user_id, kind, title) values ('51000000-0000-0000-0000-000000000001', 'x', 'spam')$q$, s1, null);
  perform t.as_user(s1); update notifications set read = true; execute 'reset role';
  perform t.eq('student can mark own read', (select count(*) from notifications where user_id = s1 and not read), 0::bigint);
  perform t.fails($q$select public.notify('51000000-0000-0000-0000-000000000001','x','y')$q$, s1, 'permission denied');
end $$;

-- ---- favourites ----
do $$
declare s1 uuid := '51000000-0000-0000-0000-000000000001'; s2 uuid := '52000000-0000-0000-0000-000000000002';
begin
  perform t.as_user(s1);
  insert into favourite_vendors values (s1, (select va from ctx)); insert into favourite_items values (s1, (select mi from ctx));
  execute 'reset role';
  perform t.fails(format($q$insert into favourite_vendors values (%L, (select va from ctx))$q$, s1), s2, 'row-level security');
  perform t.fails($q$insert into favourite_vendors values ('a0000000-0000-0000-0000-00000000000a', (select va from ctx))$q$, 'a0000000-0000-0000-0000-00000000000a', null);
  perform t.as_user(s2); perform t.eq('favourites are private', (select count(*) from favourite_vendors), 0::bigint); execute 'reset role';
end $$;

-- ---- private payment proof photos ----
do $$
begin
  insert into storage.objects (bucket_id, name) values ('proofs', '51000000-0000-0000-0000-000000000001/x.jpg');
  perform t.as_user('51000000-0000-0000-0000-000000000001'); perform t.eq('student reads own proof', (select count(*) from storage.objects where bucket_id='proofs'), 1::bigint); execute 'reset role';
  perform t.as_user('a0000000-0000-0000-0000-00000000000a'); perform t.eq('right stall reads proof', (select count(*) from storage.objects where bucket_id='proofs'), 1::bigint); execute 'reset role';
  perform t.as_user('b0000000-0000-0000-0000-00000000000b'); perform t.eq('other stall cannot read proof', (select count(*) from storage.objects where bucket_id='proofs'), 0::bigint); execute 'reset role';
  perform t.as_user('52000000-0000-0000-0000-000000000002'); perform t.eq('other student cannot read proof', (select count(*) from storage.objects where bucket_id='proofs'), 0::bigint); execute 'reset role';
  perform t.fails($q$insert into storage.objects (bucket_id, name) values ('proofs', '51000000-0000-0000-0000-000000000001/y.jpg')$q$, '52000000-0000-0000-0000-000000000002', 'row-level security');
end $$;

-- ---- payment review: reject and resubmit ----
do $$
declare o3 uuid; s1 uuid := '51000000-0000-0000-0000-000000000001';
begin
  perform t.as_user(s1);
  o3 := public.place_order((select va from ctx), jsonb_build_array(jsonb_build_object('menu_item_id',(select mi from ctx),'quantity',1)), 'DuitNow QR');
  perform public.claim_payment(o3, 'WRONG', '51000000-0000-0000-0000-000000000001/w.jpg'); execute 'reset role';
  perform t.fails(format($q$select public.reject_payment(%L, 'x')$q$, o3), s1, null);
  perform t.fails(format($q$select public.reject_payment(%L, 'x')$q$, o3), 'b0000000-0000-0000-0000-00000000000b', 'not found');
  perform t.as_user('a0000000-0000-0000-0000-00000000000a'); perform public.reject_payment(o3, 'The amount is wrong'); execute 'reset role';
  perform t.eq('rejected status', (select payment_status from orders where id=o3), 'rejected');
  perform t.eq('reject reason saved', (select payment_reject_reason from orders where id=o3), 'The amount is wrong');
  perform t.eq('student told: rejected', (select count(*) from notifications where user_id=s1 and kind='payment_rejected'), 1::bigint);
  perform t.fails(format($q$select public.reject_payment(%L, 'x')$q$, o3), 'a0000000-0000-0000-0000-00000000000a', 'no submitted receipt');
  perform t.as_user(s1); perform public.claim_payment(o3, 'RIGHT', '51000000-0000-0000-0000-000000000001/r.jpg'); execute 'reset role';
  perform t.eq('resubmit goes back to review', (select payment_claimed from orders where id=o3), true);
  perform t.eq('resubmit clears reason', (select payment_reject_reason from orders where id=o3), null);
  perform t.as_user('a0000000-0000-0000-0000-00000000000a'); perform public.confirm_payment(o3, 'DuitNow QR', 'OK'); execute 'reset role';
  perform t.eq('verified after resubmit', (select payment_status from orders where id=o3), 'paid');
  update inventory_items set unit_cost = 2.5 where name='Chicken';
  perform t.eq('unit cost stored', (select unit_cost from inventory_items where name='Chicken'), 2.5::numeric);
end $$;

-- ---- receipt photo is required; accounts cannot switch kind ----
do $$
declare s1 uuid := '51000000-0000-0000-0000-000000000001'; o4 uuid; vb uuid := 'b0000000-0000-0000-0000-00000000000b';
begin
  perform t.as_user(s1);
  o4 := public.place_order((select va from ctx), jsonb_build_array(jsonb_build_object('menu_item_id',(select mi from ctx),'quantity',1)), 'DuitNow QR'); execute 'reset role';
  perform t.fails(format($q$select public.claim_payment(%L, 'X', null)$q$, o4), s1, 'photo of your receipt');
  perform t.fails($q$update profiles set is_customer = true where id = 'b0000000-0000-0000-0000-00000000000b'$q$, vb, 'row-level security');
  perform t.fails($q$select public.place_order((select va from ctx), '[]'::jsonb, 'Cash on pickup')$q$, vb, 'Only customer accounts');
  perform t.fails($q$update profiles set role = 'customer' where id = 'b0000000-0000-0000-0000-00000000000b'$q$, vb, 'row-level security');
end $$;

-- ---- delivery photo ----
do $$
declare s1 uuid := '51000000-0000-0000-0000-000000000001'; va_ uuid := 'a0000000-0000-0000-0000-00000000000a'; vb uuid := 'b0000000-0000-0000-0000-00000000000b'; od uuid;
begin
  update vendors set offers_delivery = true where id = (select va from ctx);
  update orders set fulfilment='delivery', delivery_zone='Kolej Tun Razak', delivery_address='Block A' where id = (select id from orders where customer_id = s1 and status='Pending' limit 1) returning id into od;
  perform t.fails(format($q$select public.set_order_status(%L, 'Completed')$q$, od), va_, 'where you left the food');
  perform t.fails(format($q$select public.set_delivery_photo(%L, null)$q$, od), va_, 'photo');
  perform t.fails(format($q$select public.set_delivery_photo(%L, 'x/y.jpg')$q$, od), vb, 'not found');
  perform t.as_user(va_); perform public.set_delivery_photo(od, va_::text || '/d.jpg'); perform public.set_order_status(od, 'Completed'); execute 'reset role';
  perform t.eq('delivered', (select status from orders where id=od), 'Completed');
  perform t.eq('photo saved', (select delivery_photo is not null from orders where id=od), true);
  perform t.eq('student told delivered', (select count(*) from notifications where user_id=s1 and kind='order_delivered'), 1::bigint);
end $$;
select 'ALL DATABASE RULE TESTS PASSED' as result;
