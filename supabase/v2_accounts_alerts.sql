-- =====================================================================
-- Relaxo Bean Bag v2: customer accounts, new-order alerts (email + WhatsApp),
-- automatic bKash / Nagad / Rocket payment checks.
-- Run in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.
-- =====================================================================
create extension if not exists pgcrypto;
create extension if not exists pg_net;

-- last 10 digits of a Bangladeshi mobile number, so 017..., 88017... and +88017... match
create or replace function public.phone10(p text) returns text language sql immutable as $$
  select right(regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g'), 10)
$$;

-- ---------------------------------------------------------------------
-- 1. Customer accounts (made automatically at checkout)
-- ---------------------------------------------------------------------
create table if not exists public.customers (
  phone10 text primary key,
  phone text not null,
  name text not null default '',
  email text not null default '',
  pass_hash text,
  fails int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  last_login timestamptz
);
create table if not exists public.customer_sessions (
  token_hash text primary key,
  phone10 text not null references public.customers(phone10) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.customers enable row level security;
alter table public.customer_sessions enable row level security;
drop policy if exists customers_staff_read on public.customers;
create policy customers_staff_read on public.customers for select using (public.is_staff());
grant select on public.customers to authenticated;

create or replace function public._new_session(p10 text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare tok text := encode(gen_random_bytes(24), 'hex');
begin
  insert into customer_sessions (token_hash, phone10) values (encode(digest(tok, 'sha256'), 'hex'), p10);
  delete from customer_sessions where phone10 = p10 and created_at < now() - interval '180 days';
  return tok;
end $$;

-- Right after an order: make the account (or sign in if it already exists).
create or replace function public.customer_after_order(p_order text, p_phone text, p_password text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare p10 text := phone10(p_phone); o record; c record;
begin
  if length(coalesce(p_password, '')) < 6 then raise exception 'Choose a password of at least 6 characters.'; end if;
  select * into o from orders where id = upper(trim(p_order)) and phone10(phone) = p10 and created_at > now() - interval '2 hours';
  if not found then raise exception 'Order not found for this number.'; end if;
  select * into c from customers where phone10 = p10;
  if not found then
    insert into customers (phone10, phone, name, email, pass_hash, last_login)
      values (p10, o.phone, coalesce(o.data -> 'customer' ->> 'name', ''), coalesce(o.data -> 'customer' ->> 'email', ''), crypt(p_password, gen_salt('bf')), now());
  elsif c.pass_hash is null then
    update customers set pass_hash = crypt(p_password, gen_salt('bf')), last_login = now() where phone10 = p10;
  elsif c.pass_hash <> crypt(p_password, c.pass_hash) then
    return jsonb_build_object('exists', true);
  else
    update customers set last_login = now(), name = coalesce(nullif(o.data -> 'customer' ->> 'name', ''), name) where phone10 = p10;
  end if;
  return jsonb_build_object('token', _new_session(p10), 'name', coalesce(o.data -> 'customer' ->> 'name', ''), 'phone', o.phone);
end $$;

create or replace function public.customer_login(p_phone text, p_password text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare p10 text := phone10(p_phone); c record;
begin
  select * into c from customers where phone10 = p10;
  if not found or c.pass_hash is null then raise exception 'No account for this number yet. Your account is made when you place your first order.'; end if;
  if c.locked_until is not null and c.locked_until > now() then raise exception 'Too many wrong tries. Please wait 15 minutes, or contact us.'; end if;
  if c.pass_hash <> crypt(coalesce(p_password, ''), c.pass_hash) then
    update customers set fails = fails + 1, locked_until = case when fails + 1 >= 8 then now() + interval '15 minutes' end where phone10 = p10;
    raise exception 'Wrong mobile number or password.';
  end if;
  update customers set fails = 0, locked_until = null, last_login = now() where phone10 = p10;
  return jsonb_build_object('token', _new_session(p10), 'name', c.name, 'phone', c.phone, 'email', c.email);
end $$;

create or replace function public._customer_of(p_token text) returns text
language sql stable security definer set search_path = public, extensions as $$
  select phone10 from customer_sessions where token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex')
$$;

create or replace function public.customer_orders(p_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare p10 text := _customer_of(p_token); c record;
begin
  if p10 is null then raise exception 'Please sign in again.'; end if;
  select * into c from customers where phone10 = p10;
  return jsonb_build_object(
    'name', c.name, 'phone', c.phone, 'email', c.email,
    'orders', coalesce((select jsonb_agg(data order by created_at desc) from orders where phone10(phone) = p10), '[]'::jsonb));
end $$;

create or replace function public.customer_logout(p_token text) returns void
language sql security definer set search_path = public, extensions as $$
  delete from customer_sessions where token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex')
$$;

create or replace function public.customer_set_password(p_token text, p_old text, p_new text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare p10 text := _customer_of(p_token); c record;
begin
  if p10 is null then raise exception 'Please sign in again.'; end if;
  if length(coalesce(p_new, '')) < 6 then raise exception 'Choose a password of at least 6 characters.'; end if;
  select * into c from customers where phone10 = p10;
  if c.pass_hash <> crypt(coalesce(p_old, ''), c.pass_hash) then raise exception 'Your current password is not right.'; end if;
  update customers set pass_hash = crypt(p_new, gen_salt('bf')) where phone10 = p10;
end $$;

-- Staff: set a new password for a customer who forgot theirs.
create or replace function public.staff_reset_customer(p_phone text, p_new text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not is_staff() then raise exception 'Staff only.'; end if;
  if length(coalesce(p_new, '')) < 6 then raise exception 'Use at least 6 characters.'; end if;
  update customers set pass_hash = crypt(p_new, gen_salt('bf')), fails = 0, locked_until = null where phone10 = phone10(p_phone);
  if not found then raise exception 'No customer with this number.'; end if;
  delete from customer_sessions where phone10 = phone10(p_phone);
end $$;

-- ---------------------------------------------------------------------
-- 2. Alert settings (Owner and Manager only) and the send log
-- ---------------------------------------------------------------------
create table if not exists public.alert_settings (
  id int primary key default 1 check (id = 1),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
insert into public.alert_settings (id, data) values (1, jsonb_build_object('sms_secret', encode(gen_random_bytes(18), 'hex')))
  on conflict (id) do nothing;
alter table public.alert_settings enable row level security;
drop policy if exists alert_settings_rw on public.alert_settings;
create policy alert_settings_rw on public.alert_settings for all
  using (public.staff_role() in ('Owner', 'Manager')) with check (public.staff_role() in ('Owner', 'Manager'));
grant select, update on public.alert_settings to authenticated;

create table if not exists public.alert_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  channel text not null,
  target text not null default '',
  order_id text,
  request_id bigint,
  note text not null default ''
);
alter table public.alert_log enable row level security;
drop policy if exists alert_log_read on public.alert_log;
create policy alert_log_read on public.alert_log for select using (public.is_staff());
grant select on public.alert_log to authenticated;

create or replace function public._urlenc(t text) returns text language plpgsql immutable as $$
declare r text := ''; b bytea := convert_to(coalesce(t, ''), 'UTF8'); i int; c int;
begin
  for i in 0 .. length(b) - 1 loop
    c := get_byte(b, i);
    if (c between 48 and 57) or (c between 65 and 90) or (c between 97 and 122) or c in (45, 46, 95, 126) then r := r || chr(c);
    else r := r || '%' || upper(lpad(to_hex(c), 2, '0')); end if;
  end loop;
  return r;
end $$;

create or replace function public._send_email(cfg jsonb, to_email text, subject text, html text, oid text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare rid bigint;
begin
  if coalesce(cfg ->> 'brevo_key', '') = '' or coalesce(cfg ->> 'from_email', '') = '' or coalesce(to_email, '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return; end if;
  select net.http_post(
    url := 'https://api.brevo.com/v3/smtp/email',
    body := jsonb_build_object('sender', jsonb_build_object('name', coalesce(nullif(cfg ->> 'from_name', ''), 'Relaxo Bean Bag'), 'email', cfg ->> 'from_email'),
      'to', jsonb_build_array(jsonb_build_object('email', to_email)), 'subject', subject, 'htmlContent', html),
    headers := jsonb_build_object('api-key', cfg ->> 'brevo_key', 'content-type', 'application/json', 'accept', 'application/json')
  ) into rid;
  insert into alert_log (channel, target, order_id, request_id, note) values ('email', to_email, oid, rid, subject);
end $$;

create or replace function public._send_whatsapp(cfg jsonb, msg text, oid text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare rid bigint; ph text := regexp_replace(coalesce(cfg ->> 'wa_phone', ''), '[^0-9]', '', 'g');
begin
  if ph = '' or coalesce(cfg ->> 'wa_key', '') = '' then return; end if;
  if length(ph) = 11 and left(ph, 1) = '0' then ph := '88' || ph; end if;
  select net.http_get(url := 'https://api.callmebot.com/whatsapp.php?phone=%2B' || ph || '&apikey=' || _urlenc(cfg ->> 'wa_key') || '&text=' || _urlenc(msg)) into rid;
  insert into alert_log (channel, target, order_id, request_id, note) values ('whatsapp', '+' || ph, oid, rid, left(msg, 80));
end $$;

create or replace function public._money(n numeric) returns text language sql immutable as $$
  select 'Tk ' || to_char(coalesce(n, 0), 'FM999,999,999')
$$;

create or replace function public._order_lines(d jsonb) returns text language sql immutable as $$
  select coalesce(string_agg((it ->> 'name') || ' x ' || (it ->> 'qty'), E'\n'), '') from jsonb_array_elements(coalesce(d -> 'items', '[]'::jsonb)) it
$$;

create or replace function public.alert_new_order() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare cfg jsonb; d jsonb; site text; lines text; msg text; html text; em text;
begin
  select data into cfg from alert_settings where id = 1;
  select data into d from orders where id = new.id;  -- fresh: the payment may already be verified
  d := coalesce(d, new.data);
  if cfg is null then return new; end if;
  site := coalesce(nullif(cfg ->> 'site_url', ''), 'https://relaxo-store.pages.dev');
  lines := _order_lines(d);
  -- WhatsApp to the shop
  if coalesce((cfg ->> 'wa_on')::boolean, false) then
    msg := 'New order ' || new.id || E'\n' || coalesce(d -> 'customer' ->> 'name', '') || ' ' || new.phone || E'\n' || lines ||
      E'\nTotal ' || _money((d ->> 'total')::numeric) || ' (' || coalesce(d ->> 'payment', '') || ')' ||
      case when d -> 'manualPay' ->> 'trxId' is not null then E'\nTrxID ' || (d -> 'manualPay' ->> 'trxId') else '' end ||
      E'\n' || site || '/#/admin/orders';
    perform _send_whatsapp(cfg, msg, new.id);
  end if;
  -- email to the shop
  if coalesce((cfg ->> 'email_on')::boolean, false) then
    html := '<h2>New order ' || new.id || '</h2><p><b>' || coalesce(d -> 'customer' ->> 'name', '') || '</b>, ' || new.phone || '<br>' ||
      coalesce(d -> 'customer' ->> 'address', '') || ' (' || coalesce(d -> 'customer' ->> 'zone', '') || ')</p><p>' || replace(lines, E'\n', '<br>') ||
      '</p><p><b>Total ' || _money((d ->> 'total')::numeric) || '</b> · ' || coalesce(d ->> 'payment', '') || ' · ' || coalesce(d ->> 'paymentStatus', '') ||
      '</p><p><a href="' || site || '/#/admin/orders">Open the admin</a></p>';
    for em in select trim(x) from unnest(string_to_array(coalesce(cfg ->> 'admin_emails', ''), ',')) x loop
      perform _send_email(cfg, em, 'New order ' || new.id || ' · ' || _money((d ->> 'total')::numeric), html, new.id);
    end loop;
  end if;
  -- confirmation email to the customer
  if coalesce((cfg ->> 'customer_email_on')::boolean, false) and coalesce(d -> 'customer' ->> 'email', '') <> '' then
    html := '<h2>Thank you for your order!</h2><p>Hi ' || coalesce(d -> 'customer' ->> 'name', '') || ', we have received order <b>' || new.id ||
      '</b>. We will call you to confirm it soon.</p><p>' || replace(lines, E'\n', '<br>') || '</p><p><b>Total ' || _money((d ->> 'total')::numeric) ||
      '</b> · ' || coalesce(d ->> 'payment', '') || '</p><p>See your order any time: <a href="' || site || '/#/account">' || site || '/#/account</a></p><p>Relaxo Bean Bag</p>';
    perform _send_email(cfg, d -> 'customer' ->> 'email', 'Your Relaxo order ' || new.id, html, new.id);
  end if;
  return new;
exception when others then
  insert into alert_log (channel, order_id, note) values ('error', new.id, sqlerrm);
  return new;
end $$;
drop trigger if exists orders_alert on public.orders;
drop trigger if exists orders_b_alert on public.orders;
create trigger orders_b_alert after insert on public.orders for each row execute function public.alert_new_order();

-- Staff: send a test message to check the settings.
create or replace function public.alert_test() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare cfg jsonb; em text; n int := 0;
begin
  if public.staff_role() not in ('Owner', 'Manager') then raise exception 'Owner or Manager only.'; end if;
  select data into cfg from alert_settings where id = 1;
  if coalesce(cfg ->> 'wa_phone', '') <> '' and coalesce(cfg ->> 'wa_key', '') <> '' then
    perform _send_whatsapp(cfg, 'Test from your Relaxo admin: WhatsApp alerts work.', null); n := n + 1;
  end if;
  for em in select trim(x) from unnest(string_to_array(coalesce(cfg ->> 'admin_emails', ''), ',')) x where trim(x) <> '' loop
    perform _send_email(cfg, em, 'Test from your Relaxo admin', '<p>Email alerts work.</p>', null); n := n + 1;
  end loop;
  return n || ' test message(s) sent';
end $$;

-- What happened to each message (the reply from Brevo or CallMeBot).
create or replace function public.alert_recent() returns jsonb
language sql stable security definer set search_path = public, extensions, net as $$
  select coalesce(jsonb_agg(x order by x.at desc), '[]'::jsonb) from (
    select l.at, l.channel, l.target, l.order_id, l.note, r.status_code, left(coalesce(r.error_msg, r.content::text, ''), 160) as reply
    from alert_log l left join net._http_response r on r.id = l.request_id
    where public.is_staff() order by l.at desc limit 20) x
$$;

-- ---------------------------------------------------------------------
-- 3. Automatic payment checks from forwarded bKash / Nagad / Rocket SMS
-- ---------------------------------------------------------------------
create table if not exists public.payments_in (
  id bigserial primary key,
  at timestamptz not null default now(),
  provider text not null,
  trx_id text not null,
  amount numeric not null,
  sender text not null default '',
  raw text not null,
  order_id text
);
create unique index if not exists payments_in_trx on public.payments_in (provider, upper(trx_id));
alter table public.payments_in enable row level security;
drop policy if exists payments_in_read on public.payments_in;
create policy payments_in_read on public.payments_in for select using (public.is_staff());
grant select on public.payments_in to authenticated;

-- Match a received payment to an order with the same TrxID; amount must cover the total.
create or replace function public._match_payment(p_trx text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare pin record; o record; want numeric; method text;
begin
  select * into pin from payments_in where upper(trx_id) = upper(p_trx) order by id limit 1;
  if not found then return null; end if;
  select * into o from orders where upper(trx_id) = upper(p_trx) and coalesce(data -> 'manualPay' ->> 'status', '') = 'pending' limit 1;
  if not found then return null; end if;
  method := lower(coalesce(o.data -> 'manualPay' ->> 'method', ''));
  if method <> '' and position(pin.provider in method) = 0 then
    update orders set data = jsonb_set(data, '{manualPay,autoNote}', to_jsonb('Paid with ' || pin.provider || ', not ' || method || '. Check by hand.')) where id = o.id;
    return null;
  end if;
  want := coalesce((o.data -> 'manualPay' ->> 'amount')::numeric, (o.data ->> 'total')::numeric);
  if pin.amount + 0.5 < want then
    update orders set data = jsonb_set(data, '{manualPay,autoNote}', to_jsonb('Received ' || _money(pin.amount) || ', order total ' || _money(want) || '. Check by hand.')) where id = o.id;
    return null;
  end if;
  update orders set data = data
      || jsonb_build_object('paymentStatus', 'Paid')
      || jsonb_build_object('manualPay', (data -> 'manualPay') || jsonb_build_object('status', 'verified', 'by', 'Automatic (SMS)', 'verifiedAt', now(), 'received', pin.amount, 'from', pin.sender)),
    updated_at = now()
    where id = o.id;
  update payments_in set order_id = o.id where id = pin.id;
  return o.id;
end $$;

-- Called by the SMS forwarder app on the phone that has the shop's bKash / Nagad / Rocket SIM.
create or replace function public.sms_in(p_secret text, p_text text, p_from text default '') returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare cfg jsonb; t text := coalesce(p_text, ''); prov text; trx text; amt numeric; snd text; oid text;
begin
  select data into cfg from alert_settings where id = 1;
  if cfg is null or coalesce(cfg ->> 'sms_secret', '') = '' or p_secret is distinct from cfg ->> 'sms_secret' then raise exception 'Not allowed.'; end if;
  if t !~* 'receiv|cash ?in|money received|payment received' then return jsonb_build_object('ok', true, 'skipped', 'not an incoming payment'); end if;
  prov := case when coalesce(p_from, '') ~* 'bkash' or t ~* 'bkash' then 'bkash'
               when coalesce(p_from, '') ~* 'nagad' or t ~* 'nagad' then 'nagad'
               when coalesce(p_from, '') ~* '16216|rocket' or t ~* 'rocket|dbbl' then 'rocket'
               else 'bkash' end;
  trx := upper((regexp_match(t, '(?:TrxID|TxnID|TxnId|Trx ID|Txn ID|TrxId)[\s:.]*([A-Za-z0-9]{6,14})', 'i'))[1]);
  amt := replace((regexp_match(t, 'Tk\.?\s?([0-9][0-9,]*(?:\.[0-9]+)?)', 'i'))[1], ',', '')::numeric;
  snd := (regexp_match(t, '(01[3-9][0-9]{8})'))[1];
  if trx is null or amt is null then return jsonb_build_object('ok', false, 'skipped', 'could not read TrxID or amount'); end if;
  insert into payments_in (provider, trx_id, amount, sender, raw) values (prov, trx, amt, coalesce(snd, ''), left(t, 600))
    on conflict do nothing;
  oid := _match_payment(trx);
  return jsonb_build_object('ok', true, 'provider', prov, 'trx', trx, 'amount', amt, 'order', oid);
end $$;

-- When an order comes in after its payment SMS (the usual case), match it straight away.
create or replace function public.orders_match_payment() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  if new.trx_id is not null then perform _match_payment(new.trx_id); end if;
  return new;
end $$;
drop trigger if exists orders_payment_match on public.orders;
drop trigger if exists orders_a_payment_match on public.orders;
create trigger orders_a_payment_match after insert on public.orders for each row execute function public.orders_match_payment();

grant execute on function public.customer_after_order(text, text, text) to anon, authenticated;
grant execute on function public.customer_login(text, text) to anon, authenticated;
grant execute on function public.customer_orders(text) to anon, authenticated;
grant execute on function public.customer_logout(text) to anon, authenticated;
grant execute on function public.customer_set_password(text, text, text) to anon, authenticated;
grant execute on function public.staff_reset_customer(text, text) to authenticated;
grant execute on function public.alert_test() to authenticated;
grant execute on function public.alert_recent() to authenticated;
grant execute on function public.sms_in(text, text, text) to anon, authenticated;
revoke execute on function public._new_session(text) from public, anon, authenticated;
revoke execute on function public._customer_of(text) from public, anon, authenticated;
revoke execute on function public._send_email(jsonb, text, text, text, text) from public, anon, authenticated;
revoke execute on function public._send_whatsapp(jsonb, text, text) from public, anon, authenticated;
revoke execute on function public._match_payment(text) from public, anon, authenticated;
