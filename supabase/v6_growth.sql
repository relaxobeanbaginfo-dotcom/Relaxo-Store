-- =====================================================================
-- Relaxo Bean Bag v6: Facebook ad tools.
--   * Ad landing pages: offer price and free delivery checked by the server
--   * Ad source on every order, landing page view counts
--   * Incomplete checkouts (phone typed, order not placed)
--   * Fake-order check: no cash on delivery for risky numbers (optional)
--   * Facebook Conversions API: Purchase sent from the server
--   * Real Steadfast courier booking and status checks
-- Run in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.
-- Needs v2 (alerts) to have been run before.
-- =====================================================================
create extension if not exists pgcrypto;
create extension if not exists pg_net;

create or replace function public.relaxo_version() returns int language sql immutable as $$ select 6 $$;
grant execute on function public.relaxo_version() to anon, authenticated;

-- ---------------------------------------------------------------------
-- 1. Incomplete checkouts
-- ---------------------------------------------------------------------
create table if not exists public.checkout_drafts (
  session_id text primary key check (length(session_id) between 8 and 80),
  phone text not null,
  name text not null default '',
  data jsonb not null default '{}'::jsonb,
  status text not null default 'open' check (status in ('open', 'contacted', 'converted', 'dismissed')),
  order_id text,
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists drafts_updated_idx on public.checkout_drafts (updated_at desc);
alter table public.checkout_drafts enable row level security;
drop policy if exists drafts_staff_read on public.checkout_drafts;
create policy drafts_staff_read on public.checkout_drafts for select using (public.is_staff());
drop policy if exists drafts_staff_update on public.checkout_drafts;
create policy drafts_staff_update on public.checkout_drafts for update using (public.is_staff()) with check (public.is_staff());
drop policy if exists drafts_staff_delete on public.checkout_drafts;
create policy drafts_staff_delete on public.checkout_drafts for delete using (public.is_staff());
grant select, update, delete on public.checkout_drafts to authenticated;

create or replace function public.save_draft(p_session text, p_phone text, p_name text, p_data jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare ph text := regexp_replace(coalesce(p_phone, ''), '[\s-]', '', 'g');
begin
  if not coalesce((select (data -> 'settings' -> 'features' ->> 'drafts')::boolean from store_docs where key = 'public'), true) then return; end if;
  if ph !~ '^(\+?880|0)1[3-9][0-9]{8}$' then return; end if;
  if length(coalesce(p_session, '')) not between 8 and 80 or length(coalesce(p_data::text, '')) > 6000 then return; end if;
  insert into checkout_drafts (session_id, phone, name, data)
    values (p_session, ph, left(trim(coalesce(p_name, '')), 80), coalesce(p_data, '{}'::jsonb))
  on conflict (session_id) do update set phone = excluded.phone, name = excluded.name, data = excluded.data, updated_at = now()
    where checkout_drafts.status = 'open';
end $$;
grant execute on function public.save_draft(text, text, text, jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Landing page views
-- ---------------------------------------------------------------------
create table if not exists public.landing_stats (
  slug text not null,
  day date not null default (now() at time zone 'Asia/Dhaka')::date,
  views int not null default 0,
  primary key (slug, day)
);
alter table public.landing_stats enable row level security;
drop policy if exists landing_stats_read on public.landing_stats;
create policy landing_stats_read on public.landing_stats for select using (public.is_staff());
grant select on public.landing_stats to authenticated;

create or replace function public.landing_view(p_slug text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_slug !~ '^[a-z0-9-]{1,80}$' then return; end if;
  insert into landing_stats (slug, day, views) values (p_slug, (now() at time zone 'Asia/Dhaka')::date, 1)
    on conflict (slug, day) do update set views = landing_stats.views + 1;
end $$;
grant execute on function public.landing_view(text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. place_order with landing offers, risky-COD check and drafts
-- ---------------------------------------------------------------------
create or replace function public.place_order(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  pub jsonb; priv jsonb; prods jsonb; st jsonb; land jsonb;
  it jsonb; pi int; vi int; prod jsonb; var jsonb;
  qty int; unit int; min_unit int; price int; stock int; lprice int;
  subtotal int := 0; discount int := 0; shipping int := 0; cod_fee int := 0; gift_used int := 0; total int;
  cpn jsonb; code text; free_ship boolean := false; zone jsonb; free_over int;
  gc_code text; gi int; bal int;
  new_id text; trx text; pay text; mp jsonb; cphone text;
  c_cancel int; c_deliv int; c_recent int;
begin
  if p is null or jsonb_typeof(p -> 'items') <> 'array' or jsonb_array_length(p -> 'items') = 0 then
    raise exception 'Your cart is empty.';
  end if;
  if jsonb_array_length(p -> 'items') > 50 then raise exception 'Too many items in one order.'; end if;

  cphone := regexp_replace(coalesce(p -> 'customer' ->> 'phone', ''), '[\s-]', '', 'g');
  if cphone !~ '^(\+?880|0)1[3-9][0-9]{8}$' then raise exception 'Enter a valid Bangladeshi mobile number.'; end if;
  if length(coalesce(p -> 'customer' ->> 'name', '')) = 0 then raise exception 'Enter your name.'; end if;

  select data into pub from store_docs where key = 'public' for update;
  if pub is null then raise exception 'The shop is not set up yet. Please try again later.'; end if;
  prods := coalesce(pub -> 'products', '[]'::jsonb);
  st := coalesce(pub -> 'settings', '{}'::jsonb);

  -- an ad landing page can give an offer price and free delivery
  if coalesce(p ->> 'landing', '') <> '' then
    select l into land from jsonb_array_elements(coalesce(pub -> 'landings', '[]'::jsonb)) l
      where l ->> 'slug' = p ->> 'landing' and coalesce((l ->> 'active')::boolean, true) limit 1;
  end if;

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
    if land is not null then
      if land ->> 'productId' = prod ->> 'id' and coalesce((land ->> 'offerPrice')::int, 0) > 0 then
        min_unit := least(min_unit, (land ->> 'offerPrice')::int);
      end if;
      lprice := null;
      select (a ->> 'price')::int into lprice from jsonb_array_elements(coalesce(land -> 'addons', '[]'::jsonb)) a
        where a ->> 'productId' = prod ->> 'id' and coalesce((a ->> 'price')::int, 0) > 0 limit 1;
      if lprice is not null then min_unit := least(min_unit, lprice); end if;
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
  if land is not null and coalesce((land ->> 'freeDelivery')::boolean, false) then free_ship := true; end if;
  if p ->> 'delivery' = 'Store pickup' and coalesce((st ->> 'pickup')::boolean, false) then shipping := 0;
  elsif free_ship or coalesce((st ->> 'freeAll')::boolean, false) or (free_over > 0 and subtotal - discount >= free_over) then shipping := 0;
  else shipping := coalesce((zone ->> 'fee')::int, 0); end if;

  pay := coalesce(p ->> 'payment', '');
  if pay = 'Cash on delivery' then
    if not coalesce((st -> 'pay' -> 'cod' ->> 'on')::boolean, true) then raise exception 'Cash on delivery is not available.'; end if;
    -- fake-order check: numbers that cancel a lot, or order many times in a day, pay in advance
    if coalesce((st -> 'features' ->> 'blockRiskyCod')::boolean, false) then
      select count(*) filter (where o.status = 'Cancelled'), count(*) filter (where o.status = 'Delivered'),
             count(*) filter (where o.status = 'Placed' and o.created_at > now() - interval '1 day')
        into c_cancel, c_deliv, c_recent
        from orders o where phone10(o.phone) = phone10(cphone);
      if c_recent >= 3 or (c_cancel >= greatest(1, coalesce((st -> 'features' ->> 'riskCancels')::int, 2)) and c_cancel > c_deliv) then
        raise exception 'Cash on delivery is not available for this mobile number. Please pay in advance with bKash or Nagad, or call us.';
      end if;
    end if;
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
      new_id, cphone, 'Placed', trx,
      p || jsonb_build_object(
        'id', new_id, 'createdAt', to_char(now() at time zone 'Asia/Dhaka', 'YYYY-MM-DD'),
        'subtotal', subtotal, 'discount', discount, 'shipping', shipping, 'codFee', cod_fee,
        'giftUsed', gift_used, 'loyaltyUsed', 0, 'total', total, 'status', 'Placed',
        'landing', case when land is not null then to_jsonb(land ->> 'slug') else 'null'::jsonb end,
        'paymentStatus', case when mp is not null then 'Awaiting verification' when pay = 'Cash on delivery' then 'Due on delivery' else 'Pending' end,
        'manualPay', coalesce(mp, 'null'::jsonb),
        'timeline', jsonb_build_array(jsonb_build_object('status', 'Placed', 'at', to_char(now() at time zone 'Asia/Dhaka', 'YYYY-MM-DD')))
      )
    );
  exception when unique_violation then
    raise exception 'That transaction ID is already used on another order. Check the ID, or contact us.';
  end;

  update store_docs set data = jsonb_set(data, '{products}', prods), updated_at = now() where key = 'public';

  if coalesce(p ->> 'draftSession', '') <> '' then
    update checkout_drafts set status = 'converted', order_id = new_id, updated_at = now() where session_id = p ->> 'draftSession';
  end if;

  return (select data from orders where id = new_id);
end;
$$;
revoke all on function public.place_order(jsonb) from public;
grant execute on function public.place_order(jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 4. Facebook Conversions API: a Purchase event for every web order,
--    sent by the server (works even when the browser blocks the Pixel).
--    Same event ID as the Pixel, so Facebook counts each order once.
-- ---------------------------------------------------------------------
create or replace function public._sha(t text) returns text
language sql immutable set search_path = public, extensions as $$
  select encode(digest(lower(trim(coalesce(t, ''))), 'sha256'), 'hex')
$$;

create or replace function public._fb_send(cfg jsonb, pix text, ev jsonb, oid text, note text)
returns bigint language plpgsql security definer set search_path = public, extensions as $$
declare body jsonb; rid bigint;
begin
  body := jsonb_build_object('data', jsonb_build_array(ev));
  if coalesce(cfg ->> 'capi_test', '') <> '' then body := body || jsonb_build_object('test_event_code', cfg ->> 'capi_test'); end if;
  select net.http_post(url := 'https://graph.facebook.com/v21.0/' || pix || '/events?access_token=' || _urlenc(cfg ->> 'capi_token'),
    body := body, headers := jsonb_build_object('content-type', 'application/json')) into rid;
  insert into alert_log (channel, target, order_id, request_id, note) values ('facebook', pix, oid, rid, note);
  return rid;
end $$;
revoke execute on function public._fb_send(jsonb, text, jsonb, text, text) from public, anon, authenticated;

create or replace function public.fb_capi_order() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare cfg jsonb; pix text; d jsonb; ud jsonb; p10 text; fname text; ct text; ids jsonb; n int; site text;
begin
  select data into cfg from alert_settings where id = 1;
  if cfg is null or not coalesce((cfg ->> 'capi_on')::boolean, false) or coalesce(cfg ->> 'capi_token', '') = '' then return new; end if;
  select data -> 'settings' -> 'pixel' ->> 'id' into pix from store_docs where key = 'public';
  if coalesce(pix, '') !~ '^[0-9]{6,20}$' then return new; end if;
  d := new.data;
  if coalesce(d ->> 'channel', 'Web') <> 'Web' then return new; end if;
  p10 := phone10(new.phone);
  fname := split_part(trim(coalesce(d -> 'customer' ->> 'name', '')), ' ', 1);
  ct := regexp_replace(lower(coalesce(d -> 'customer' ->> 'district', '')), '[^a-z]', '', 'g');
  ud := jsonb_build_object('ph', jsonb_build_array(_sha('880' || p10)), 'external_id', jsonb_build_array(_sha(p10)), 'country', jsonb_build_array(_sha('bd')));
  if fname <> '' then ud := ud || jsonb_build_object('fn', jsonb_build_array(_sha(fname))); end if;
  if ct <> '' then ud := ud || jsonb_build_object('ct', jsonb_build_array(_sha(ct))); end if;
  if coalesce(d -> 'customer' ->> 'email', '') <> '' then ud := ud || jsonb_build_object('em', jsonb_build_array(_sha(d -> 'customer' ->> 'email'))); end if;
  if coalesce(d -> 'fb' ->> 'fbp', '') <> '' then ud := ud || jsonb_build_object('fbp', d -> 'fb' ->> 'fbp'); end if;
  if coalesce(d -> 'fb' ->> 'fbc', '') <> '' then ud := ud || jsonb_build_object('fbc', d -> 'fb' ->> 'fbc'); end if;
  if coalesce(d -> 'fb' ->> 'ua', '') <> '' then ud := ud || jsonb_build_object('client_user_agent', left(d -> 'fb' ->> 'ua', 400)); end if;
  select coalesce(jsonb_agg(i ->> 'productId'), '[]'::jsonb), coalesce(sum((i ->> 'qty')::int), 0) into ids, n
    from jsonb_array_elements(coalesce(d -> 'items', '[]'::jsonb)) i;
  site := coalesce(nullif(cfg ->> 'site_url', ''), 'https://relaxo-store.pages.dev');
  perform _fb_send(cfg, pix, jsonb_build_object(
    'event_name', 'Purchase', 'event_time', extract(epoch from now())::bigint, 'event_id', new.id, 'action_source', 'website',
    'event_source_url', coalesce(nullif(d -> 'fb' ->> 'url', ''), site),
    'user_data', ud,
    'custom_data', jsonb_build_object('currency', 'BDT', 'value', coalesce((d ->> 'total')::numeric, 0), 'content_ids', ids,
      'content_type', 'product', 'num_items', n, 'order_id', new.id)), new.id, 'Purchase ' || coalesce(d ->> 'total', ''));
  return new;
exception when others then
  insert into alert_log (channel, order_id, note) values ('error', new.id, 'Facebook: ' || sqlerrm);
  return new;
end $$;
drop trigger if exists orders_c_capi on public.orders;
create trigger orders_c_capi after insert on public.orders for each row execute function public.fb_capi_order();

create or replace function public.fb_capi_test() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare cfg jsonb; pix text;
begin
  if public.staff_role() not in ('Owner', 'Manager') then raise exception 'Owner or Manager only.'; end if;
  select data into cfg from alert_settings where id = 1;
  select data -> 'settings' -> 'pixel' ->> 'id' into pix from store_docs where key = 'public';
  if coalesce(pix, '') !~ '^[0-9]{6,20}$' then raise exception 'Save your Pixel ID first.'; end if;
  if coalesce(cfg ->> 'capi_token', '') = '' then raise exception 'Save your Conversions API access token first.'; end if;
  perform _fb_send(cfg, pix, jsonb_build_object('event_name', 'Purchase', 'event_time', extract(epoch from now())::bigint,
    'event_id', 'TEST-' || extract(epoch from now())::bigint, 'action_source', 'website',
    'event_source_url', coalesce(nullif(cfg ->> 'site_url', ''), 'https://relaxo-store.pages.dev'),
    'user_data', jsonb_build_object('ph', jsonb_build_array(_sha('8801700000000')), 'country', jsonb_build_array(_sha('bd')), 'client_user_agent', 'Relaxo admin test'),
    'custom_data', jsonb_build_object('currency', 'BDT', 'value', 1)), null, 'Test event');
  return 'Test event sent';
end $$;
grant execute on function public.fb_capi_test() to authenticated;

-- ---------------------------------------------------------------------
-- 5. Steadfast courier: book parcels and check delivery status.
--    Keys are kept in alert_settings (Owner and Manager only).
-- ---------------------------------------------------------------------
create or replace function public._order_step(d jsonb, s text) returns jsonb language sql immutable as $$
  select jsonb_set(jsonb_set(d, '{status}', to_jsonb(s)), '{timeline}',
    coalesce(d -> 'timeline', '[]'::jsonb) || jsonb_build_array(jsonb_build_object('status', s, 'at', to_char(now() at time zone 'Asia/Dhaka', 'YYYY-MM-DD'))))
$$;

create or replace function public.steadfast_send(p_order text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare cfg jsonb; d jsonb; rid bigint; cod int; ph text;
begin
  if not public.is_staff() then raise exception 'Staff only.'; end if;
  select data into cfg from alert_settings where id = 1;
  if coalesce(cfg ->> 'sf_key', '') = '' or coalesce(cfg ->> 'sf_secret', '') = '' then
    raise exception 'Add your Steadfast API key and secret key in Store settings first.';
  end if;
  select data into d from orders where id = p_order for update;
  if d is null then raise exception 'Order not found.'; end if;
  if coalesce(d -> 'courier' ->> 'consignmentId', '') <> '' then raise exception 'This order is already booked with Steadfast.'; end if;
  if d -> 'courier' ->> 'state' = 'sending' then raise exception 'This order is being booked. Wait a few seconds.'; end if;
  ph := '0' || phone10(coalesce(d -> 'customer' ->> 'phone', ''));
  cod := case when coalesce(d ->> 'paymentStatus', '') ilike 'Due on delivery%' then coalesce((d ->> 'total')::int, 0) else 0 end;
  select net.http_post(url := 'https://portal.packzy.com/api/v1/create_order',
    body := jsonb_build_object('invoice', p_order, 'recipient_name', left(coalesce(d -> 'customer' ->> 'name', 'Customer'), 100),
      'recipient_phone', ph, 'recipient_address', left(coalesce(nullif(d -> 'customer' ->> 'address', ''), '-'), 250),
      'cod_amount', cod, 'note', left(coalesce(d ->> 'note', ''), 200)),
    headers := jsonb_build_object('Api-Key', cfg ->> 'sf_key', 'Secret-Key', cfg ->> 'sf_secret', 'Content-Type', 'application/json'),
    timeout_milliseconds := 15000) into rid;
  update orders set data = jsonb_set(data, '{courier}', jsonb_build_object('name', 'Steadfast', 'state', 'sending', 'req', rid, 'cod', cod, 'sentAt', now())),
    updated_at = now() where id = p_order;
  return 'sent';
end $$;

-- ask Steadfast for the latest status of booked parcels (last 30 days, not finished)
create or replace function public.steadfast_check() returns int
language plpgsql security definer set search_path = public, extensions as $$
declare cfg jsonb; o record; rid bigint; n int := 0;
begin
  if not public.is_staff() then raise exception 'Staff only.'; end if;
  select data into cfg from alert_settings where id = 1;
  if coalesce(cfg ->> 'sf_key', '') = '' then raise exception 'Add your Steadfast keys first.'; end if;
  for o in select id, data from orders
    where data -> 'courier' ->> 'name' = 'Steadfast' and data -> 'courier' ->> 'state' = 'booked'
      and coalesce(data -> 'courier' ->> 'consignmentId', '') <> '' and created_at > now() - interval '30 days'
      and coalesce(data -> 'courier' ->> 'status', '') not in ('delivered', 'partial_delivered', 'cancelled')
    limit 100 loop
    select net.http_get(url := 'https://portal.packzy.com/api/v1/status_by_cid/' || (o.data -> 'courier' ->> 'consignmentId'),
      headers := jsonb_build_object('Api-Key', cfg ->> 'sf_key', 'Secret-Key', cfg ->> 'sf_secret', 'Content-Type', 'application/json'),
      timeout_milliseconds := 15000) into rid;
    update orders set data = jsonb_set(jsonb_set(data, '{courier,state}', '"checking"'), '{courier,req}', to_jsonb(rid)), updated_at = now() where id = o.id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- read Steadfast's answers and update the orders
create or replace function public.steadfast_sync() returns int
language plpgsql security definer set search_path = public, extensions, net as $$
declare o record; r record; j jsonb; c jsonb; s text; d jsonb; n int := 0; err text;
begin
  if not public.is_staff() then raise exception 'Staff only.'; end if;
  for o in select id, status, data from orders
    where data -> 'courier' ->> 'name' = 'Steadfast' and data -> 'courier' ->> 'state' in ('sending', 'checking') limit 200 loop
    select status_code, content, error_msg, timed_out into r from net._http_response where id = (o.data -> 'courier' ->> 'req')::bigint;
    if not found then
      if (o.data -> 'courier' ->> 'sentAt')::timestamptz < now() - interval '10 minutes' and o.data -> 'courier' ->> 'state' = 'sending' then
        update orders set data = jsonb_set(data, '{courier}', (data -> 'courier') || '{"state":"failed","error":"No answer from Steadfast. Try again."}'::jsonb) where id = o.id;
      elsif o.data -> 'courier' ->> 'state' = 'checking' then
        update orders set data = jsonb_set(data, '{courier,state}', '"booked"') where id = o.id;
      end if;
      continue;
    end if;
    begin j := r.content::jsonb; exception when others then j := null; end;
    d := o.data; c := d -> 'courier';
    if c ->> 'state' = 'sending' then
      if r.status_code = 200 and j ? 'consignment' then
        c := c || jsonb_build_object('state', 'booked', 'consignmentId', j -> 'consignment' ->> 'consignment_id',
          'tracking', j -> 'consignment' ->> 'tracking_code', 'status', coalesce(j -> 'consignment' ->> 'status', 'in_review'), 'error', null);
        d := jsonb_set(d, '{courier}', c);
        if o.status in ('Placed', 'Confirmed') then d := _order_step(d, 'Packed'); end if;
      else
        err := coalesce(j ->> 'message', r.error_msg, 'Steadfast answered ' || coalesce(r.status_code::text, 'nothing'));
        if j ? 'errors' then err := err || ' ' || (j -> 'errors')::text; end if;
        d := jsonb_set(d, '{courier}', jsonb_build_object('name', 'Steadfast', 'state', 'failed', 'error', left(err, 300)));
      end if;
    else
      c := c || jsonb_build_object('state', 'booked', 'checkedAt', now());
      if r.status_code = 200 and j ? 'delivery_status' then
        s := j ->> 'delivery_status';
        c := c || jsonb_build_object('status', s);
        d := jsonb_set(d, '{courier}', c);
        if s in ('delivered', 'delivered_approval_pending', 'partial_delivered', 'partial_delivered_approval_pending') and o.status <> 'Delivered' then
          d := _order_step(d, 'Delivered');
        elsif s in ('cancelled', 'cancelled_approval_pending') and o.status not in ('Cancelled', 'Delivered') then
          d := _order_step(d || '{"returnedByCourier":true}'::jsonb, 'Cancelled');
        elsif s in ('pending', 'in_review', 'hold') and o.status in ('Placed', 'Confirmed', 'Packed') then
          d := _order_step(d, 'Shipped');
        end if;
      else
        d := jsonb_set(d, '{courier}', c || jsonb_build_object('checkError', left(coalesce(j ->> 'message', r.error_msg, 'HTTP ' || r.status_code), 200)));
      end if;
    end if;
    update orders set data = d, status = d ->> 'status', updated_at = now() where id = o.id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- test the keys: asks for the account balance; read the answer with steadfast_answer
create or replace function public.steadfast_test() returns bigint
language plpgsql security definer set search_path = public, extensions as $$
declare cfg jsonb; rid bigint;
begin
  if public.staff_role() not in ('Owner', 'Manager') then raise exception 'Owner or Manager only.'; end if;
  select data into cfg from alert_settings where id = 1;
  if coalesce(cfg ->> 'sf_key', '') = '' or coalesce(cfg ->> 'sf_secret', '') = '' then raise exception 'Add both keys first.'; end if;
  select net.http_get(url := 'https://portal.packzy.com/api/v1/get_balance',
    headers := jsonb_build_object('Api-Key', cfg ->> 'sf_key', 'Secret-Key', cfg ->> 'sf_secret', 'Content-Type', 'application/json'),
    timeout_milliseconds := 15000) into rid;
  return rid;
end $$;
create or replace function public.steadfast_answer(p_id bigint) returns jsonb
language sql stable security definer set search_path = public, net as $$
  select case when public.staff_role() in ('Owner', 'Manager') then
    (select jsonb_build_object('status', status_code, 'body', left(coalesce(content, error_msg, ''), 400)) from net._http_response where id = p_id) end
$$;

grant execute on function public.steadfast_send(text) to authenticated;
grant execute on function public.steadfast_check() to authenticated;
grant execute on function public.steadfast_sync() to authenticated;
grant execute on function public.steadfast_test() to authenticated;
grant execute on function public.steadfast_answer(bigint) to authenticated;
revoke execute on function public.steadfast_send(text) from anon;
revoke execute on function public.steadfast_check() from anon;
revoke execute on function public.steadfast_sync() from anon;
revoke execute on function public.steadfast_test() from anon;
revoke execute on function public.steadfast_answer(bigint) from anon;
revoke execute on function public.fb_capi_test() from anon;

-- forms: allow nothing new; store docs may now hold "landings" (no schema change needed)
