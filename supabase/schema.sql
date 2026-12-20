-- Vendora database schema. Run this whole file once in Supabase: SQL Editor > New query > paste > Run.
-- It creates the tables, row level security (RLS) policies, ordering functions and the image bucket.

create extension if not exists pgcrypto;

-- ============ TABLES ============
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('vendor','customer')),
  is_customer boolean not null default false,   -- true for customers; a business owner can switch it on to order food too
  full_name text not null default '',
  phone text not null default '',
  whatsapp text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.vendors (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references public.profiles(id) on delete cascade,
  name text not null,
  description text not null default '',
  location text not null default '',
  phone text not null default '',
  whatsapp text not null default '',
  logo_url text,
  is_open boolean not null default true,
  offers_delivery boolean not null default false,
  payment_options jsonb not null default '{}'::jsonb,
  prep_minutes int not null default 20 check (prep_minutes between 5 and 180),
  delivery_zones jsonb not null default '[]'::jsonb,   -- [{"name":"Kolej Tun Dr Ismail (KTDI)","fee":1,"minutes":5}]
  delivery_fee numeric(6,2) not null default 0 check (delivery_fee >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors(id) on delete cascade,
  name text not null,
  kind text not null default 'ingredient' check (kind in ('ingredient','ready')),
  unit text not null default 'pcs',
  quantity numeric(12,3) not null default 0 check (quantity >= 0),
  reorder_level numeric(12,3) not null default 0 check (reorder_level >= 0),
  available boolean not null default true,
  unit_cost numeric(10,4) check (unit_cost is null or unit_cost >= 0),   -- RM per unit, used for ingredient cost and profit
  created_at timestamptz not null default now()
);

create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors(id) on delete cascade,
  name text not null,
  description text not null default '',
  category text not null default 'Other',
  price numeric(8,2) not null check (price >= 0),
  image_url text,
  available boolean not null default true,
  created_at timestamptz not null default now()
);

-- Which inventory items one serving of a menu item uses (links menu availability to stock).
create table if not exists public.menu_item_ingredients (
  menu_item_id uuid not null references public.menu_items(id) on delete cascade,
  inventory_item_id uuid not null references public.inventory_items(id) on delete cascade,
  quantity numeric(12,3) not null check (quantity > 0),
  primary key (menu_item_id, inventory_item_id)
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_no bigint generated always as identity,
  vendor_id uuid not null references public.vendors(id) on delete cascade,
  customer_id uuid not null references public.profiles(id) on delete cascade,
  customer_name text not null,
  customer_phone text not null default '',
  customer_whatsapp text not null default '',
  status text not null default 'Pending'
    check (status in ('Pending','Confirmed','Preparing','Ready for Pickup','Completed','Cancelled')),
  pickup_time text not null default 'ASAP',   -- no longer chosen by students; see eta_min / eta_max
  payment_method text not null
    check (payment_method in ('DuitNow QR','Online Banking (FPX)','Touch ''n Go eWallet','Cash on pickup')),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid','paid','refunded','rejected')),
  payment_reject_reason text,
  payment_claimed boolean not null default false,   -- student says they paid; vendor must still confirm
  payment_ref text,
  paid_at timestamptz,
  note text not null default '',
  fulfilment text not null default 'pickup' check (fulfilment in ('pickup','delivery')),
  delivery_address text not null default '',
  delivery_fee numeric(6,2) not null default 0,
  total numeric(10,2) not null default 0,
  stock_deducted jsonb,                              -- inventory taken for this order (null = not yet deducted)
  created_at timestamptz not null default now()
);

-- Upgrade for databases created before payment review and ingredient costs existed.
alter table public.orders add column if not exists payment_reject_reason text;
alter table public.inventory_items add column if not exists unit_cost numeric(10,4) check (unit_cost is null or unit_cost >= 0);
do $$ begin
  alter table public.orders drop constraint if exists orders_payment_status_check;
  alter table public.orders add constraint orders_payment_status_check check (payment_status in ('unpaid','paid','refunded','rejected'));
end $$;

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  menu_item_id uuid references public.menu_items(id) on delete set null,
  name text not null,
  price numeric(8,2) not null,
  quantity int not null check (quantity > 0)
);

create table if not exists public.payment_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  vendor_id uuid not null references public.vendors(id) on delete cascade,
  kind text not null check (kind in ('payment','refund')),
  amount numeric(10,2) not null,
  method text,
  reference text,
  created_at timestamptz not null default now()
);

-- Upgrading a database created before delivery existed? These lines add the new columns safely.
alter table public.vendors add column if not exists offers_delivery boolean not null default false;
alter table public.vendors add column if not exists payment_options jsonb not null default '{}'::jsonb;
alter table public.vendors add column if not exists prep_minutes int not null default 20;
alter table public.vendors add column if not exists delivery_zones jsonb not null default '[]'::jsonb;
alter table public.orders add column if not exists delivery_zone text not null default '';
alter table public.orders add column if not exists travel_minutes int not null default 0;
alter table public.orders add column if not exists eta_min int not null default 0;
alter table public.orders add column if not exists eta_max int not null default 0;
alter table public.orders add column if not exists delivery_photo text;      -- photo of where the food was left, in the private 'proofs' bucket
alter table public.orders add column if not exists payment_proof text;      -- storage path in the private 'proofs' bucket
alter table public.orders alter column pickup_time set default 'ASAP';
alter table public.vendors add column if not exists delivery_fee numeric(6,2) not null default 0;
alter table public.orders add column if not exists fulfilment text not null default 'pickup';
alter table public.orders add column if not exists delivery_address text not null default '';
alter table public.orders add column if not exists delivery_fee numeric(6,2) not null default 0;

-- ============ COLLECTION NUMBER, SCHEDULED PICKUP ============
-- A short unique code (like K7F2) the student shows at the stall. Ambiguous characters (0/O, 1/I) are left out.
create or replace function public.gen_collection_code() returns text
language plpgsql as $$
declare chars text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; code text; i int;
begin
  perform pg_advisory_xact_lock(7001);          -- one at a time, so two orders can never get the same code
  loop
    code := '';
    for i in 1..4 loop code := code || substr(chars, 1 + floor(random() * length(chars))::int, 1); end loop;
    exit when not exists (select 1 from public.orders where collection_code = code);
  end loop;
  return code;
end $$;
alter table public.orders add column if not exists collection_code text;
alter table public.orders add column if not exists scheduled_for timestamptz;     -- optional later pickup time chosen by the student
alter table public.orders alter column collection_code set default public.gen_collection_code();
update public.orders set collection_code = public.gen_collection_code() where collection_code is null;
alter table public.orders alter column collection_code set not null;
create unique index if not exists idx_orders_collection_code on public.orders(collection_code);

create index if not exists idx_orders_vendor on public.orders(vendor_id, created_at desc);
create index if not exists idx_orders_customer on public.orders(customer_id, created_at desc);
create index if not exists idx_menu_vendor on public.menu_items(vendor_id);
create index if not exists idx_inv_vendor on public.inventory_items(vendor_id);

-- ============ HELPERS ============
create or replace function public.owns_vendor(v uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.vendors where id = v and owner_id = auth.uid())
$$;

create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

alter table public.profiles add column if not exists is_customer boolean not null default false;
update public.profiles set is_customer = true where role = 'customer' and not is_customer;

create or replace function public.my_is_customer() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_customer from public.profiles where id = auth.uid()), false)
$$;
-- A customer account, or a business owner who chose to order food as well.
create or replace function public.can_order() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'customer' or is_customer from public.profiles where id = auth.uid()), false)
$$;
-- Customer and business accounts stay separate: nobody can switch their own account to the other kind.
drop function if exists public.enable_customer_access();

-- Creates the profile (and the business, for vendors) as soon as a user signs up.
-- The sign-up form sends these details as user metadata, so this also works when email confirmation is on.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  r text := coalesce(m->>'role', 'customer');
begin
  if r not in ('vendor','customer') then r := 'customer'; end if;
  insert into public.profiles (id, role, is_customer, full_name, phone, whatsapp)
  values (new.id, r, r = 'customer', coalesce(m->>'full_name',''), coalesce(m->>'phone',''), coalesce(m->>'whatsapp',''));
  if r = 'vendor' then
    insert into public.vendors (owner_id, name, description, location, phone, whatsapp)
    values (new.id, coalesce(nullif(m->>'business_name',''), 'My food business'),
            coalesce(m->>'description',''), coalesce(m->>'location',''),
            coalesce(m->>'phone',''), coalesce(m->>'whatsapp',''));
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============ PUBLIC MENU VIEW ============
-- Students can see whether an item can be ordered right now without being able to read the vendor's inventory.
create or replace view public.menu_public as
select m.id, m.vendor_id, m.name, m.description, m.category, m.price, m.image_url, m.available,
  (m.available and not exists (
     select 1 from public.menu_item_ingredients r
     join public.inventory_items i on i.id = r.inventory_item_id
     where r.menu_item_id = m.id and (not i.available or i.quantity < r.quantity)
  )) as orderable
from public.menu_items m;
grant select on public.menu_public to anon, authenticated;

-- ============ ROW LEVEL SECURITY ============
alter table public.profiles enable row level security;
alter table public.vendors enable row level security;
alter table public.inventory_items enable row level security;
alter table public.menu_items enable row level security;
alter table public.menu_item_ingredients enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payment_events enable row level security;

-- profiles: you only see and edit your own (you cannot change your role)
drop policy if exists "profiles read own" on public.profiles;
create policy "profiles read own" on public.profiles for select to authenticated using (id = auth.uid());
drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid() and role = public.my_role() and is_customer = public.my_is_customer());

-- vendors: everyone can browse; only the owner can change
drop policy if exists "vendors public read" on public.vendors;
create policy "vendors public read" on public.vendors for select to anon, authenticated using (true);
drop policy if exists "vendors owner update" on public.vendors;
create policy "vendors owner update" on public.vendors for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- menu: everyone can read; only the owner can write
drop policy if exists "menu public read" on public.menu_items;
create policy "menu public read" on public.menu_items for select to anon, authenticated using (true);
drop policy if exists "menu owner insert" on public.menu_items;
create policy "menu owner insert" on public.menu_items for insert to authenticated with check (public.owns_vendor(vendor_id));
drop policy if exists "menu owner update" on public.menu_items;
create policy "menu owner update" on public.menu_items for update to authenticated
  using (public.owns_vendor(vendor_id)) with check (public.owns_vendor(vendor_id));
drop policy if exists "menu owner delete" on public.menu_items;
create policy "menu owner delete" on public.menu_items for delete to authenticated using (public.owns_vendor(vendor_id));

-- recipes and inventory: owner only (students never see stock numbers)
drop policy if exists "recipe owner all" on public.menu_item_ingredients;
create policy "recipe owner all" on public.menu_item_ingredients for all to authenticated
  using (exists (select 1 from public.menu_items m where m.id = menu_item_id and public.owns_vendor(m.vendor_id)))
  with check (exists (select 1 from public.menu_items m where m.id = menu_item_id and public.owns_vendor(m.vendor_id)));
drop policy if exists "inventory owner all" on public.inventory_items;
create policy "inventory owner all" on public.inventory_items for all to authenticated
  using (public.owns_vendor(vendor_id)) with check (public.owns_vendor(vendor_id));

-- orders: the student who placed it and the vendor who received it can read. Nobody writes directly:
-- all changes go through the functions below so the rules (stock, payment) cannot be bypassed.
drop policy if exists "orders read" on public.orders;
create policy "orders read" on public.orders for select to authenticated
  using (customer_id = auth.uid() or public.owns_vendor(vendor_id));
drop policy if exists "order items read" on public.order_items;
create policy "order items read" on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and (o.customer_id = auth.uid() or public.owns_vendor(o.vendor_id))));
drop policy if exists "payment events read" on public.payment_events;
create policy "payment events read" on public.payment_events for select to authenticated
  using (public.owns_vendor(vendor_id) or exists (select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid()));

-- ============ ORDER FUNCTIONS ============
-- Student places an order. Prices and availability are read from the database, never trusted from the browser.
drop function if exists public.place_order(uuid, jsonb, text, text, text);
drop function if exists public.place_order(uuid, jsonb, text, text, text, text, text);
drop function if exists public.place_order(uuid, jsonb, text, text, text, text, text, timestamptz);
create or replace function public.place_order(p_vendor uuid, p_items jsonb, p_method text, p_note text default '', p_fulfilment text default 'pickup', p_address text default '', p_zone text default '', p_schedule timestamptz default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  prof public.profiles%rowtype;
  v public.vendors%rowtype;
  it jsonb; mp record; qty int; tot numeric(10,2) := 0; oid uuid;
  zone jsonb; dfee numeric(6,2) := 0; dmin int := 0;
begin
  if uid is null then raise exception 'Please log in first'; end if;
  select * into prof from public.profiles where id = uid;
  if prof.role is distinct from 'customer' and not coalesce(prof.is_customer, false) then raise exception 'Only customer accounts can place orders'; end if;
  select * into v from public.vendors where id = p_vendor;
  if not found then raise exception 'That business was not found'; end if;
  if not v.is_open then raise exception '% is not taking orders right now', v.name; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Your cart is empty'; end if;
  if p_method not in ('DuitNow QR','Online Banking (FPX)','Touch ''n Go eWallet','Cash on pickup') then raise exception 'Choose a payment method'; end if;
  if p_fulfilment not in ('pickup','delivery') then raise exception 'Choose pickup or delivery'; end if;
  if p_schedule is not null then
    if p_fulfilment <> 'pickup' then raise exception 'Scheduling is only available for pickup'; end if;
    if p_schedule < now() + make_interval(mins => v.prep_minutes - 2) then raise exception 'Choose a pickup time at least % minutes from now', v.prep_minutes; end if;
    if p_schedule > now() + interval '36 hours' then raise exception 'Pickup can be scheduled up to 36 hours ahead'; end if;
  end if;
  if p_fulfilment = 'delivery' then
    if not v.offers_delivery then raise exception '% does not offer delivery', v.name; end if;
    if length(trim(coalesce(p_address,''))) < 3 then raise exception 'Enter your room or block'; end if;
    select z into zone from jsonb_array_elements(v.delivery_zones) as t(z) where z->>'name' = p_zone limit 1;
    if zone is null then raise exception '% does not deliver to that kolej', v.name; end if;
    dfee := coalesce((zone->>'fee')::numeric, 0);
    dmin := coalesce((zone->>'minutes')::int, 10);
  end if;

  insert into public.orders (vendor_id, customer_id, customer_name, customer_phone, customer_whatsapp, payment_method, note, fulfilment, delivery_address, delivery_zone, delivery_fee, travel_minutes, eta_min, eta_max, scheduled_for)
  values (p_vendor, uid, prof.full_name, prof.phone, prof.whatsapp, p_method, left(coalesce(p_note,''), 300), p_fulfilment,
          case when p_fulfilment = 'delivery' then left(trim(p_address), 200) else '' end,
          case when p_fulfilment = 'delivery' then p_zone else '' end, dfee, dmin, v.prep_minutes + dmin, v.prep_minutes + dmin + 10, p_schedule)
  returning id into oid;

  for it in select * from jsonb_array_elements(p_items) loop
    qty := (it->>'quantity')::int;
    if qty is null or qty < 1 or qty > 20 then raise exception 'Invalid quantity'; end if;
    select * into mp from public.menu_public where id = (it->>'menu_item_id')::uuid and vendor_id = p_vendor;
    if not found then raise exception 'An item is no longer on the menu'; end if;
    if not mp.orderable then raise exception '% is sold out', mp.name; end if;
    insert into public.order_items (order_id, menu_item_id, name, price, quantity) values (oid, mp.id, mp.name, mp.price, qty);
    tot := tot + mp.price * qty;
  end loop;

  update public.orders set total = tot + dfee where id = oid;
  perform public.notify((select owner_id from public.vendors where id = p_vendor), 'new_order',
    'New order VD-' || (select order_no from public.orders where id = oid),
    prof.full_name || ' · RM ' || to_char(tot + dfee, 'FM999990.00') || ' · ' || p_fulfilment || ' · collection ' || (select collection_code from public.orders where id = oid), '/business/orders');
  return oid;
end $$;

-- Vendor changes an order's status. STOCK RULE: ingredients are deducted once, when an order first becomes
-- Confirmed (or later). Cancelling it or moving it back to Pending returns that stock. Completing does not deduct again.
create or replace function public.set_order_status(p_order uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare
  o public.orders%rowtype; want boolean; need jsonb; short text;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or not public.owns_vendor(o.vendor_id) then raise exception 'Order not found'; end if;
  if p_status not in ('Pending','Confirmed','Preparing','Ready for Pickup','Completed','Cancelled') then raise exception 'Invalid status'; end if;
  if p_status = 'Completed' and o.fulfilment = 'delivery' and o.delivery_photo is null then raise exception 'Add a photo of where you left the food first'; end if;
  want := p_status in ('Confirmed','Preparing','Ready for Pickup','Completed');

  if want and o.stock_deducted is null then
    select coalesce(jsonb_object_agg(s.iid::text, s.qty), '{}'::jsonb) into need from (
      select r.inventory_item_id as iid, sum(r.quantity * oi.quantity) as qty
      from public.order_items oi join public.menu_item_ingredients r on r.menu_item_id = oi.menu_item_id
      where oi.order_id = o.id group by r.inventory_item_id) s;
    select string_agg(i.name, ', ') into short
      from public.inventory_items i join jsonb_each_text(need) n on n.key = i.id::text
      where i.quantity < n.value::numeric;
    if short is not null then raise exception 'Not enough stock: %', short; end if;
    update public.inventory_items i set quantity = i.quantity - n.value::numeric
      from jsonb_each_text(need) n where n.key = i.id::text;
    update public.orders set stock_deducted = need where id = o.id;
  elsif not want and o.stock_deducted is not null then
    update public.inventory_items i set quantity = i.quantity + n.value::numeric
      from jsonb_each_text(o.stock_deducted) n where n.key = i.id::text;
    update public.orders set stock_deducted = null where id = o.id;
  end if;

  update public.orders set status = p_status where id = o.id;
end $$;

-- Only the vendor can mark an order as paid.
create or replace function public.confirm_payment(p_order uuid, p_method text, p_ref text default null) returns void
language plpgsql security definer set search_path = public as $$
declare o public.orders%rowtype; ref text;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or not public.owns_vendor(o.vendor_id) then raise exception 'Order not found'; end if;
  if o.status = 'Cancelled' then raise exception 'This order was cancelled'; end if;
  if o.payment_status = 'paid' then raise exception 'This order is already marked as paid'; end if;
  ref := coalesce(nullif(trim(p_ref),''), 'PAY-' || o.order_no);
  update public.orders set payment_status = 'paid', payment_method = p_method, payment_ref = ref, paid_at = now(), payment_claimed = false, payment_reject_reason = null where id = o.id;
  insert into public.payment_events (order_id, vendor_id, kind, amount, method, reference) values (o.id, o.vendor_id, 'payment', o.total, p_method, ref);
end $$;

create or replace function public.mark_refunded(p_order uuid) returns void
language plpgsql security definer set search_path = public as $$
declare o public.orders%rowtype;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or not public.owns_vendor(o.vendor_id) then raise exception 'Order not found'; end if;
  if o.status <> 'Cancelled' or o.payment_status <> 'paid' then raise exception 'Only cancelled, paid orders can be refunded'; end if;
  update public.orders set payment_status = 'refunded' where id = o.id;
  insert into public.payment_events (order_id, vendor_id, kind, amount, method, reference) values (o.id, o.vendor_id, 'refund', o.total, o.payment_method, o.payment_ref);
end $$;

-- Student tells the vendor they have paid. This does NOT mark the order paid.
drop function if exists public.claim_payment(uuid, text);
create or replace function public.claim_payment(p_order uuid, p_ref text default null, p_proof text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_proof is null or length(trim(p_proof)) = 0 then raise exception 'Add a photo of your receipt first'; end if;
  update public.orders set payment_status = 'unpaid', payment_claimed = true, payment_reject_reason = null,
    payment_ref = coalesce(nullif(trim(p_ref),''), payment_ref), payment_proof = coalesce(p_proof, payment_proof)
  where id = p_order and customer_id = auth.uid() and payment_status in ('unpaid','rejected') and status <> 'Cancelled';
  if not found then raise exception 'Order not found'; end if;
end $$;

-- Vendor rejects a submitted receipt (wrong amount, unreadable, money not received). The student can submit again.
create or replace function public.reject_payment(p_order uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare o public.orders%rowtype;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or not public.owns_vendor(o.vendor_id) then raise exception 'Order not found'; end if;
  if o.status = 'Cancelled' then raise exception 'This order was cancelled'; end if;
  if o.payment_status <> 'unpaid' or not o.payment_claimed then raise exception 'There is no submitted receipt to reject'; end if;
  update public.orders set payment_status = 'rejected', payment_claimed = false,
    payment_reject_reason = coalesce(nullif(trim(p_reason),''), 'The stall could not verify this payment.') where id = o.id;
end $$;
revoke all on function public.reject_payment(uuid, text) from public, anon;
grant execute on function public.reject_payment(uuid, text) to authenticated;


create or replace function public.cancel_my_order(p_order uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.orders set status = 'Cancelled' where id = p_order and customer_id = auth.uid() and status = 'Pending';
  if not found then raise exception 'Only orders the vendor has not confirmed yet can be cancelled'; end if;
end $$;

revoke all on function public.place_order(uuid, jsonb, text, text, text, text, text, timestamptz) from public, anon;
-- The business attaches a photo of where the food was left, then marks the order delivered.
create or replace function public.set_delivery_photo(p_order uuid, p_photo text) returns void
language plpgsql security definer set search_path = public as $$
declare o public.orders%rowtype;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or not public.owns_vendor(o.vendor_id) then raise exception 'Order not found'; end if;
  if o.fulfilment <> 'delivery' then raise exception 'This is a pickup order'; end if;
  if o.status = 'Cancelled' then raise exception 'This order was cancelled'; end if;
  if p_photo is null or length(trim(p_photo)) = 0 then raise exception 'Add a photo of where you left the food'; end if;
  update public.orders set delivery_photo = p_photo where id = o.id;
end $$;
revoke all on function public.set_delivery_photo(uuid, text) from public, anon;
grant execute on function public.set_delivery_photo(uuid, text) to authenticated;
revoke all on function public.set_order_status(uuid, text) from public, anon;
revoke all on function public.confirm_payment(uuid, text, text) from public, anon;
revoke all on function public.mark_refunded(uuid) from public, anon;
revoke all on function public.claim_payment(uuid, text, text) from public, anon;
revoke all on function public.cancel_my_order(uuid) from public, anon;
grant execute on function public.place_order(uuid, jsonb, text, text, text, text, text, timestamptz) to authenticated;
grant execute on function public.set_order_status(uuid, text) to authenticated;
grant execute on function public.confirm_payment(uuid, text, text) to authenticated;
grant execute on function public.mark_refunded(uuid) to authenticated;
grant execute on function public.claim_payment(uuid, text, text) to authenticated;
grant execute on function public.cancel_my_order(uuid) to authenticated;

-- ============ STORAGE (logos and food photos) ============
insert into storage.buckets (id, name, public) values ('media', 'media', true) on conflict (id) do nothing;
drop policy if exists "media public read" on storage.objects;
create policy "media public read" on storage.objects for select using (bucket_id = 'media');
drop policy if exists "media owner upload" on storage.objects;
create policy "media owner upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "media owner update" on storage.objects;
create policy "media owner update" on storage.objects for update to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "media owner delete" on storage.objects;
create policy "media owner delete" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);

-- ============ STORAGE (payment proof photos: private) ============
-- A student uploads into their own folder. Only that student and the vendor the order belongs to can read it.
insert into storage.buckets (id, name, public) values ('proofs', 'proofs', false) on conflict (id) do nothing;
drop policy if exists "proofs student upload" on storage.objects;
create policy "proofs student upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'proofs' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "proofs read" on storage.objects;
create policy "proofs read" on storage.objects for select to authenticated
  using (bucket_id = 'proofs' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or exists (select 1 from public.orders o where o.payment_proof = storage.objects.name and public.owns_vendor(o.vendor_id))
    or exists (select 1 from public.orders o where o.delivery_photo = storage.objects.name and (o.customer_id = auth.uid() or public.owns_vendor(o.vendor_id)))));

-- ============ FAVOURITES (students) ============
create table if not exists public.favourite_vendors (
  customer_id uuid not null references public.profiles(id) on delete cascade,
  vendor_id uuid not null references public.vendors(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (customer_id, vendor_id)
);
create table if not exists public.favourite_items (
  customer_id uuid not null references public.profiles(id) on delete cascade,
  menu_item_id uuid not null references public.menu_items(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (customer_id, menu_item_id)
);
alter table public.favourite_vendors enable row level security;
alter table public.favourite_items enable row level security;
drop policy if exists "fav vendors own" on public.favourite_vendors;
create policy "fav vendors own" on public.favourite_vendors for all to authenticated
  using (customer_id = auth.uid()) with check (customer_id = auth.uid() and public.can_order());
drop policy if exists "fav items own" on public.favourite_items;
create policy "fav items own" on public.favourite_items for all to authenticated
  using (customer_id = auth.uid()) with check (customer_id = auth.uid() and public.can_order());

-- ============ NOTIFICATIONS ============
-- Written only by the database (functions and triggers below). Users can read their own and mark them read.
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null default '',
  link text not null default '',
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_notifications_user on public.notifications(user_id, created_at desc);
alter table public.notifications enable row level security;
drop policy if exists "notifications read own" on public.notifications;
create policy "notifications read own" on public.notifications for select to authenticated using (user_id = auth.uid());
drop policy if exists "notifications mark read" on public.notifications;
create policy "notifications mark read" on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke update on public.notifications from authenticated;
grant update (read) on public.notifications to authenticated;     -- the only thing a user may change

-- Internal helper (not callable from the browser).
create or replace function public.notify(p_user uuid, p_kind text, p_title text, p_body text default '', p_link text default '')
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_user is not null then
    insert into public.notifications (user_id, kind, title, body, link) values (p_user, p_kind, p_title, left(p_body, 300), p_link);
  end if;
end $$;
revoke all on function public.notify(uuid, text, text, text, text) from public, anon, authenticated;

-- Order changes tell the other side.
create or replace function public.orders_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner uuid; ono text := 'VD-' || new.order_no;
begin
  select owner_id into owner from public.vendors where id = new.vendor_id;
  if new.status is distinct from old.status then
    if new.status = 'Cancelled' then
      if auth.uid() = new.customer_id then
        perform public.notify(owner, 'order_cancelled', ono || ' was cancelled', new.customer_name || ' cancelled this order.', '/business/orders');
      else
        perform public.notify(new.customer_id, 'order_cancelled', 'Order ' || ono || ' was cancelled', 'The stall cancelled your order.', '/orders');
      end if;
    elsif new.status = 'Confirmed' then
      perform public.notify(new.customer_id, 'order_confirmed', 'Order ' || ono || ' confirmed', 'The stall accepted your order. Collection number ' || new.collection_code || '.', '/orders');
    elsif new.status = 'Completed' and new.fulfilment = 'delivery' then
      perform public.notify(new.customer_id, 'order_delivered', 'Order ' || ono || ' delivered', 'Open the order to see where it was left.', '/orders');
    elsif new.status = 'Ready for Pickup' then
      perform public.notify(new.customer_id, 'order_ready',
        case when new.fulfilment = 'delivery' then 'Your order is on the way' else 'Your order is ready for pickup' end,
        ono || ' · collection number ' || new.collection_code, '/orders');
    end if;
  end if;
  if new.payment_claimed and not old.payment_claimed then
    perform public.notify(owner, 'payment_sent', new.customer_name || ' says they paid', ono || ' · RM ' || to_char(new.total, 'FM999990.00') || case when new.payment_proof is not null then ' · receipt attached' else '' end, '/business/payments');
  end if;
  if new.payment_status = 'rejected' and old.payment_status is distinct from 'rejected' then
    perform public.notify(new.customer_id, 'payment_rejected', 'Receipt not accepted', ono || ': ' || coalesce(new.payment_reject_reason, 'please check your payment') || '. You can submit it again.', '/orders');
  end if;
  if new.payment_status = 'paid' and old.payment_status is distinct from 'paid' then
    perform public.notify(new.customer_id, 'payment_confirmed', 'Payment confirmed', ono || ' is marked paid.', '/orders');
  end if;
  return new;
end $$;
drop trigger if exists orders_notify on public.orders;
create trigger orders_notify after update on public.orders for each row execute function public.orders_notify();

-- Stock going low (or out) tells the business owner once, at the moment it crosses the line.
create or replace function public.inventory_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  if new.quantity < old.quantity and (
       (new.quantity <= new.reorder_level and old.quantity > old.reorder_level) or (new.quantity <= 0 and old.quantity > 0)) then
    select owner_id into owner from public.vendors where id = new.vendor_id;
    perform public.notify(owner, 'low_stock',
      case when new.quantity <= 0 then new.name || ' is out of stock' else 'Low stock: ' || new.name end,
      trim(to_char(new.quantity, 'FM999990.###')) || ' ' || new.unit || ' left (alert at ' || trim(to_char(new.reorder_level, 'FM999990.###')) || ').', '/business/inventory');
  end if;
  return new;
end $$;
drop trigger if exists inventory_notify on public.inventory_items;
create trigger inventory_notify after update of quantity on public.inventory_items for each row execute function public.inventory_notify();

-- ============================================================================
-- Table permissions for the Data API.
-- New Supabase projects do not hand the browser roles (anon, authenticated) access to new tables
-- automatically, which shows up as "permission denied for table profiles". Grant it here.
-- Row Level Security (enabled on every table above) still decides which rows each person can see or change.
-- ============================================================================
grant usage on schema public to anon, authenticated;
grant select on all tables in schema public to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;
grant select on public.menu_public to anon, authenticated;
-- Re-apply the narrower rules that the broad grant above would otherwise undo:
revoke update on public.notifications from authenticated;
grant update (read) on public.notifications to authenticated;       -- the only thing a user may change
revoke all on function public.notify(uuid, text, text, text, text) from public, anon, authenticated;
