-- =====================================================================
-- Relaxo Bean Bag: database setup for Supabase.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Safe to run again: it only creates what is missing and replaces functions.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- tables ----------
-- Store data as documents: 'public' (catalogue, settings, site text, reviews,
-- coupons) is readable by everyone; 'private' (gift cards, suppliers, logs)
-- only by staff.
create table if not exists public.store_docs (
  key text primary key check (key in ('public', 'private')),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Staff who can open the admin. They sign in with Supabase Auth (email + password).
create table if not exists public.staff (
  email text primary key,
  name text not null default '',
  role text not null check (role in ('Owner', 'Manager', 'Inventory', 'Support')),
  created_at timestamptz not null default now()
);

create sequence if not exists public.order_seq start 1001;

create table if not exists public.orders (
  id text primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  phone text not null default '',
  status text not null default 'Placed',
  trx_id text,
  data jsonb not null
);
create index if not exists orders_created_idx on public.orders (created_at desc);
-- One transaction ID can pay for only one order (unless that payment was rejected).
create unique index if not exists orders_trx_unique on public.orders (upper(trx_id))
  where trx_id is not null and coalesce(data -> 'manualPay' ->> 'status', '') <> 'rejected';

create table if not exists public.chat_messages (
  id bigserial primary key,
  session_id text not null check (length(session_id) between 8 and 80),
  sender text not null check (sender in ('customer', 'agent', 'bot')),
  text text not null check (length(text) between 1 and 2000),
  name text,
  phone text,
  at timestamptz not null default now()
);
create index if not exists chat_session_idx on public.chat_messages (session_id, id);

-- Forms customers send: returns, reviews, business applications, contact, newsletter, gift card requests.
create table if not exists public.submissions (
  id bigserial primary key,
  kind text not null check (kind in ('return', 'review', 'b2b', 'contact', 'newsletter', 'gift_request')),
  data jsonb not null,
  status text not null default 'new',
  at timestamptz not null default now()
);
create index if not exists submissions_at_idx on public.submissions (at desc);

-- ---------- who is staff ----------
create or replace function public.staff_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.staff
  where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  limit 1;
$$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select public.staff_role() is not null;
$$;

-- ---------- row level security ----------
alter table public.store_docs enable row level security;
alter table public.staff enable row level security;
alter table public.orders enable row level security;
alter table public.chat_messages enable row level security;
alter table public.submissions enable row level security;

drop policy if exists docs_read on public.store_docs;
create policy docs_read on public.store_docs for select using (key = 'public' or public.is_staff());
drop policy if exists docs_insert on public.store_docs;
create policy docs_insert on public.store_docs for insert with check (public.is_staff());
drop policy if exists docs_update on public.store_docs;
create policy docs_update on public.store_docs for update using (public.is_staff()) with check (public.is_staff());

drop policy if exists staff_read on public.staff;
create policy staff_read on public.staff for select using (public.is_staff());
drop policy if exists staff_write on public.staff;
create policy staff_write on public.staff for all using (public.staff_role() = 'Owner') with check (public.staff_role() = 'Owner');

drop policy if exists orders_staff_read on public.orders;
create policy orders_staff_read on public.orders for select using (public.is_staff());
drop policy if exists orders_staff_update on public.orders;
create policy orders_staff_update on public.orders for update using (public.is_staff()) with check (public.is_staff());
drop policy if exists orders_staff_insert on public.orders;
create policy orders_staff_insert on public.orders for insert with check (public.is_staff());
drop policy if exists orders_owner_delete on public.orders;
create policy orders_owner_delete on public.orders for delete using (public.staff_role() in ('Owner', 'Manager'));

drop policy if exists chat_staff_read on public.chat_messages;
create policy chat_staff_read on public.chat_messages for select using (public.is_staff());
drop policy if exists chat_staff_insert on public.chat_messages;
create policy chat_staff_insert on public.chat_messages for insert with check (public.is_staff() and sender = 'agent');

drop policy if exists sub_staff_read on public.submissions;
create policy sub_staff_read on public.submissions for select using (public.is_staff());
drop policy if exists sub_staff_update on public.submissions;
create policy sub_staff_update on public.submissions for update using (public.is_staff()) with check (public.is_staff());
drop policy if exists sub_staff_delete on public.submissions;
create policy sub_staff_delete on public.submissions for delete using (public.is_staff());

-- ---------- customer actions (run with the server's rights, checked inside) ----------

-- Place an order. The server re-checks every price, the stock, delivery charge,
-- coupon and gift card, takes the stock, and gives the order its number.
create or replace function public.place_order(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  pub jsonb; priv jsonb; prods jsonb; st jsonb;
  it jsonb; pi int; vi int; prod jsonb; var jsonb;
  qty int; unit int; min_unit int; price int; stock int;
  subtotal int := 0; discount int := 0; shipping int := 0; cod_fee int := 0; gift_used int := 0; total int;
  cpn jsonb; code text; free_ship boolean := false; zone jsonb; free_over int;
  gc_code text; gi int; bal int;
  new_id text; trx text; pay text; mp jsonb; phone text;
begin
  if p is null or jsonb_typeof(p -> 'items') <> 'array' or jsonb_array_length(p -> 'items') = 0 then
    raise exception 'Your cart is empty.';
  end if;
  if jsonb_array_length(p -> 'items') > 50 then raise exception 'Too many items in one order.'; end if;

  phone := regexp_replace(coalesce(p -> 'customer' ->> 'phone', ''), '[\s-]', '', 'g');
  if phone !~ '^(\+?880|0)1[3-9][0-9]{8}$' then raise exception 'Enter a valid Bangladeshi mobile number.'; end if;
  if length(coalesce(p -> 'customer' ->> 'name', '')) = 0 then raise exception 'Enter your name.'; end if;

  select data into pub from store_docs where key = 'public' for update;
  if pub is null then raise exception 'The shop is not set up yet. Please try again later.'; end if;
  prods := coalesce(pub -> 'products', '[]'::jsonb);
  st := coalesce(pub -> 'settings', '{}'::jsonb);

  for it in select * from jsonb_array_elements(p -> 'items') loop
    select (e.ord - 1)::int, e.val into pi, prod
      from jsonb_array_elements(prods) with ordinality as e(val, ord)
      where e.val ->> 'id' = it ->> 'productId' limit 1;
    if prod is null then raise exception 'A product in your cart is no longer available. Please refresh.'; end if;
    select (e.ord - 1)::int, e.val into vi, var
      from jsonb_array_elements(prod -> 'variants') with ordinality as e(val, ord)
      where e.val ->> 'id' = it ->> 'variantId' limit 1;
    if var is null then raise exception '% : that option is no longer available.', prod ->> 'name'; end if;

    qty := coalesce((it ->> 'qty')::int, 0);
    if qty < 1 or qty > 99 then raise exception 'Check the quantity for %.', prod ->> 'name'; end if;
    stock := coalesce((var ->> 'stock')::int, 0);
    if stock < qty then raise exception '% (%) has only % left.', prod ->> 'name', var ->> 'label', stock; end if;

    price := (prod ->> 'price')::int;
    min_unit := price;
    if coalesce((st -> 'wholesale' ->> 'on')::boolean, false) and qty >= coalesce((st -> 'wholesale' ->> 'minQty')::int, 9999) then
      min_unit := round(price * (1 - coalesce((st -> 'wholesale' ->> 'pct')::numeric, 0) / 100));
    end if;
    unit := coalesce((it ->> 'unit')::int, price);
    if unit < min_unit or unit > price then raise exception 'Prices have changed. Please refresh the page and try again.'; end if;
    subtotal := subtotal + unit * qty;

    prods := jsonb_set(prods, array[pi::text, 'variants', vi::text, 'stock'], to_jsonb(stock - qty));
    prod := null; var := null;
  end loop;

  -- coupon
  code := upper(trim(coalesce(p ->> 'couponCode', '')));
  if code <> '' then
    select c into cpn from jsonb_array_elements(coalesce(pub -> 'coupons', '[]'::jsonb)) c
      where upper(c ->> 'code') = code and coalesce((c ->> 'active')::boolean, false) limit 1;
    if cpn is null then raise exception 'That coupon is not valid.'; end if;
    if subtotal < coalesce((cpn ->> 'min')::int, 0) then raise exception 'Coupon % needs a bigger order.', code; end if;
    if cpn ->> 'type' = 'percent' then discount := round(subtotal * (cpn ->> 'value')::numeric / 100);
    elsif cpn ->> 'type' = 'fixed' then discount := (cpn ->> 'value')::int;
    elsif cpn ->> 'type' = 'ship' then free_ship := true; end if;
  end if;
  discount := least(discount, subtotal);

  -- delivery
  select z into zone from jsonb_array_elements(coalesce(st -> 'zones', '[]'::jsonb)) z
    where z ->> 'zone' = coalesce(p -> 'customer' ->> 'zone', '') limit 1;
  if zone is null then zone := coalesce(st -> 'zones' -> 0, '{"fee":0}'::jsonb); end if;
  free_over := coalesce((st ->> 'freeOver')::int, 0);
  if p ->> 'delivery' = 'Store pickup' and coalesce((st ->> 'pickup')::boolean, false) then shipping := 0;
  elsif free_ship or coalesce((st ->> 'freeAll')::boolean, false) or (free_over > 0 and subtotal - discount >= free_over) then shipping := 0;
  else shipping := coalesce((zone ->> 'fee')::int, 0); end if;

  pay := coalesce(p ->> 'payment', '');
  if pay = 'Cash on delivery' then
    if not coalesce((st -> 'pay' -> 'cod' ->> 'on')::boolean, true) then raise exception 'Cash on delivery is not available.'; end if;
    cod_fee := coalesce((st ->> 'codFee')::int, 0);
  end if;

  total := subtotal - discount + shipping + cod_fee;

  -- gift card (kept in the private document)
  gc_code := upper(trim(coalesce(p ->> 'giftCode', '')));
  if gc_code <> '' and coalesce((st -> 'gift' ->> 'on')::boolean, false) then
    select data into priv from store_docs where key = 'private' for update;
    select (e.ord - 1)::int, (e.val ->> 'balance')::int into gi, bal
      from jsonb_array_elements(coalesce(priv -> 'giftCards', '[]'::jsonb)) with ordinality as e(val, ord)
      where upper(e.val ->> 'code') = gc_code limit 1;
    if gi is null then raise exception 'Gift card not found.'; end if;
    gift_used := least(coalesce(bal, 0), total);
    if gift_used > 0 then
      update store_docs set data = jsonb_set(data, array['giftCards', gi::text, 'balance'], to_jsonb(bal - gift_used)), updated_at = now()
        where key = 'private';
    end if;
  end if;
  total := total - gift_used;

  if coalesce((p ->> 'total')::int, -1) <> total then
    raise exception 'Prices have changed. Please refresh the page and try again.';
  end if;

  -- manual bKash / Nagad / Rocket payment
  mp := p -> 'manualPay';
  if mp is not null and jsonb_typeof(mp) = 'object' then
    trx := upper(trim(coalesce(mp ->> 'trxId', '')));
    if trx !~ '^[A-Z0-9]{6,14}$' then raise exception 'Enter the transaction ID (TrxID) from your payment message.'; end if;
    mp := mp || jsonb_build_object('trxId', trx, 'status', 'pending', 'amount', total, 'at', now());
  else
    mp := null;
  end if;

  new_id := 'RB' || nextval('order_seq');
  begin
    insert into orders (id, phone, status, trx_id, data) values (
      new_id, phone, 'Placed', trx,
      p || jsonb_build_object(
        'id', new_id, 'createdAt', to_char(now() at time zone 'Asia/Dhaka', 'YYYY-MM-DD'),
        'subtotal', subtotal, 'discount', discount, 'shipping', shipping, 'codFee', cod_fee,
        'giftUsed', gift_used, 'loyaltyUsed', 0, 'total', total, 'status', 'Placed',
        'paymentStatus', case when mp is not null then 'Awaiting verification' when pay = 'Cash on delivery' then 'Due on delivery' else 'Pending' end,
        'manualPay', coalesce(mp, 'null'::jsonb),
        'timeline', jsonb_build_array(jsonb_build_object('status', 'Placed', 'at', to_char(now() at time zone 'Asia/Dhaka', 'YYYY-MM-DD')))
      )
    );
  exception when unique_violation then
    raise exception 'That transaction ID is already used on another order. Check the ID, or contact us.';
  end;

  update store_docs set data = jsonb_set(data, '{products}', prods), updated_at = now() where key = 'public';

  return (select data from orders where id = new_id);
end;
$$;

-- Track an order with its number and the last 4 digits (or all) of the phone number.
create or replace function public.track_order(p_id text, p_phone text) returns jsonb
language sql stable security definer set search_path = public as $$
  select data - 'customer' || jsonb_build_object('customer', jsonb_build_object('name', data -> 'customer' ->> 'name'))
  from public.orders
  where id = upper(trim(p_id))
    and length(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g')) >= 4
    and right(phone, 4) = right(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'), 4)
  limit 1;
$$;

-- Live chat for customers: send and read one conversation (its id is a long random code).
create or replace function public.chat_send(p_session text, p_sender text, p_text text, p_name text default null, p_phone text default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare new_id bigint; recent int;
begin
  if p_sender not in ('customer', 'bot') then raise exception 'Not allowed.'; end if;
  select count(*) into recent from chat_messages where session_id = p_session and at > now() - interval '1 minute';
  if recent > 20 then raise exception 'Please wait a moment before sending more messages.'; end if;
  insert into chat_messages (session_id, sender, text, name, phone)
    values (p_session, p_sender, left(trim(p_text), 2000), nullif(left(trim(coalesce(p_name, '')), 80), ''), nullif(left(trim(coalesce(p_phone, '')), 20), ''))
    returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.chat_get(p_session text, p_after bigint default 0)
returns setof public.chat_messages language sql stable security definer set search_path = public as $$
  select * from public.chat_messages where session_id = p_session and id > coalesce(p_after, 0) order by id limit 200;
$$;

-- Customer forms.
create or replace function public.submit_form(p_kind text, p_data jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare new_id bigint;
begin
  if length(p_data::text) > 8000 then raise exception 'That message is too long.'; end if;
  insert into submissions (kind, data) values (p_kind, p_data) returning id into new_id;
  return new_id;
end;
$$;

-- Gift card balance check at checkout.
create or replace function public.gift_balance(p_code text) returns int
language sql stable security definer set search_path = public as $$
  select (c ->> 'balance')::int
  from public.store_docs d, jsonb_array_elements(coalesce(d.data -> 'giftCards', '[]'::jsonb)) c
  where d.key = 'private' and upper(c ->> 'code') = upper(trim(p_code))
  limit 1;
$$;

-- ---------- permissions ----------
revoke all on function public.place_order(jsonb) from public;
grant execute on function public.place_order(jsonb) to anon, authenticated;
grant execute on function public.track_order(text, text) to anon, authenticated;
grant execute on function public.chat_send(text, text, text, text, text) to anon, authenticated;
grant execute on function public.chat_get(text, bigint) to anon, authenticated;
grant execute on function public.submit_form(text, jsonb) to anon, authenticated;
grant execute on function public.gift_balance(text) to anon, authenticated;
grant execute on function public.is_staff() to anon, authenticated;
grant execute on function public.staff_role() to anon, authenticated;

grant select on public.store_docs to anon, authenticated;
grant insert, update on public.store_docs to authenticated;
grant select, insert, update, delete on public.staff to authenticated;
grant select, insert, update, delete on public.orders to authenticated;
grant select, insert on public.chat_messages to authenticated;
grant usage, select on sequence public.chat_messages_id_seq to authenticated;
grant select, update, delete on public.submissions to authenticated;

-- ---------- photo storage ----------
insert into storage.buckets (id, name, public)
values ('media', 'media', true)
on conflict (id) do update set public = true;

drop policy if exists media_read on storage.objects;
create policy media_read on storage.objects for select using (bucket_id = 'media');
drop policy if exists media_staff_insert on storage.objects;
create policy media_staff_insert on storage.objects for insert to authenticated with check (bucket_id = 'media' and public.is_staff());
drop policy if exists media_staff_update on storage.objects;
create policy media_staff_update on storage.objects for update to authenticated using (bucket_id = 'media' and public.is_staff());
drop policy if exists media_staff_delete on storage.objects;
create policy media_staff_delete on storage.objects for delete to authenticated using (bucket_id = 'media' and public.is_staff());

-- ---------- first owner ----------
insert into public.staff (email, name, role)
values ('relaxobeanbaginfo@gmail.com', 'Nazmul Hasan', 'Owner')
on conflict (email) do update set role = 'Owner', name = excluded.name;
