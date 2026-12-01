-- Relaxo v4: phone number is the customer's account (no password); Telegram order alerts.

-- Right after an order: the account is the phone number. Placing the order proves it is theirs.
create or replace function public.customer_after_order(p_order text, p_phone text, p_password text default null)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare p10 text := phone10(p_phone); o record;
begin
  select * into o from orders where id = upper(trim(p_order)) and phone10(phone) = p10 and created_at > now() - interval '2 hours';
  if not found then raise exception 'Order not found for this number.'; end if;
  insert into customers (phone10, phone, name, email, last_login)
    values (p10, o.phone, coalesce(o.data -> 'customer' ->> 'name', ''), coalesce(o.data -> 'customer' ->> 'email', ''), now())
    on conflict (phone10) do update set last_login = now(),
      name = coalesce(nullif(excluded.name, ''), customers.name), email = coalesce(nullif(excluded.email, ''), customers.email);
  return jsonb_build_object('token', _new_session(p10), 'name', coalesce(o.data -> 'customer' ->> 'name', ''), 'phone', o.phone);
end $$;

-- Sign in on another device: phone number + any one of your order numbers.
create or replace function public.customer_login_order(p_phone text, p_order text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare p10 text := phone10(p_phone); o record; c record;
begin
  if length(p10) <> 10 then raise exception 'Enter your mobile number, for example 01XXXXXXXXX.'; end if;
  select * into c from customers where phone10 = p10;
  if found and c.locked_until is not null and c.locked_until > now() then raise exception 'Too many wrong tries. Please wait 15 minutes, or contact us.'; end if;
  select * into o from orders where id = upper(trim(coalesce(p_order, ''))) and phone10(phone) = p10;
  if not found then
    if c.phone10 is not null then
      update customers set fails = fails + 1, locked_until = case when fails + 1 >= 8 then now() + interval '15 minutes' end where phone10 = p10;
    end if;
    raise exception 'That order number does not match this mobile number.';
  end if;
  insert into customers (phone10, phone, name, email, last_login)
    values (p10, o.phone, coalesce(o.data -> 'customer' ->> 'name', ''), coalesce(o.data -> 'customer' ->> 'email', ''), now())
    on conflict (phone10) do update set last_login = now(), fails = 0, locked_until = null;
  select * into c from customers where phone10 = p10;
  return jsonb_build_object('token', _new_session(p10), 'name', c.name, 'phone', c.phone);
end $$;
grant execute on function public.customer_after_order(text, text, text) to anon, authenticated;
grant execute on function public.customer_login_order(text, text) to anon, authenticated;

-- Telegram alert to the shop
create or replace function public._send_telegram(cfg jsonb, msg text, oid text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare rid bigint; chat text;
begin
  if coalesce(cfg ->> 'tg_token', '') = '' or coalesce(cfg ->> 'tg_chat', '') = '' then return; end if;
  foreach chat in array string_to_array(cfg ->> 'tg_chat', ',') loop
    chat := trim(chat);
    continue when chat = '';
    select net.http_post(url := 'https://api.telegram.org/bot' || (cfg ->> 'tg_token') || '/sendMessage',
      body := jsonb_build_object('chat_id', chat, 'text', msg, 'disable_web_page_preview', true),
      headers := jsonb_build_object('content-type', 'application/json')) into rid;
    insert into alert_log (channel, target, order_id, request_id, note) values ('telegram', chat, oid, rid, left(msg, 80));
  end loop;
end $$;
revoke execute on function public._send_telegram(jsonb, text, text) from public, anon, authenticated;

create or replace function public.alert_new_order() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare cfg jsonb; d jsonb; site text; lines text; msg text; html text; em text;
begin
  select data into cfg from alert_settings where id = 1;
  select data into d from orders where id = new.id;
  d := coalesce(d, new.data);
  if cfg is null then return new; end if;
  site := coalesce(nullif(cfg ->> 'site_url', ''), 'https://relaxo-store.pages.dev');
  lines := _order_lines(d);
  msg := 'New order ' || new.id || E'\n' || coalesce(d -> 'customer' ->> 'name', '') || ' ' || new.phone || E'\n' || lines ||
    E'\nTotal ' || _money((d ->> 'total')::numeric) || ' (' || coalesce(d ->> 'payment', '') || ', ' || coalesce(d ->> 'paymentStatus', '') || ')' ||
    case when d -> 'manualPay' ->> 'trxId' is not null then E'\nTrxID ' || (d -> 'manualPay' ->> 'trxId') else '' end ||
    E'\n' || site || '/#/admin/orders';
  if coalesce((cfg ->> 'tg_on')::boolean, false) then perform _send_telegram(cfg, msg, new.id); end if;
  if coalesce((cfg ->> 'wa_on')::boolean, false) then perform _send_whatsapp(cfg, msg, new.id); end if;
  if coalesce((cfg ->> 'email_on')::boolean, false) then
    html := '<h2>New order ' || new.id || '</h2><p><b>' || coalesce(d -> 'customer' ->> 'name', '') || '</b>, ' || new.phone || '<br>' ||
      coalesce(d -> 'customer' ->> 'address', '') || ' (' || coalesce(d -> 'customer' ->> 'zone', '') || ')</p><p>' || replace(lines, E'\n', '<br>') ||
      '</p><p><b>Total ' || _money((d ->> 'total')::numeric) || '</b> · ' || coalesce(d ->> 'payment', '') || ' · ' || coalesce(d ->> 'paymentStatus', '') ||
      '</p><p><a href="' || site || '/#/admin/orders">Open the admin</a></p>';
    for em in select trim(x) from unnest(string_to_array(coalesce(cfg ->> 'admin_emails', ''), ',')) x where trim(x) <> '' loop
      perform _send_email(cfg, em, 'New order ' || new.id || ' · ' || _money((d ->> 'total')::numeric), html, new.id);
    end loop;
  end if;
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

create or replace function public.alert_test() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare cfg jsonb; em text; n int := 0;
begin
  if public.staff_role() not in ('Owner', 'Manager') then raise exception 'Owner or Manager only.'; end if;
  select data into cfg from alert_settings where id = 1;
  if coalesce(cfg ->> 'tg_token', '') <> '' and coalesce(cfg ->> 'tg_chat', '') <> '' then
    perform _send_telegram(cfg, 'Test from your Relaxo admin: Telegram order alerts work.', null); n := n + 1;
  end if;
  if coalesce(cfg ->> 'wa_phone', '') <> '' and coalesce(cfg ->> 'wa_key', '') <> '' then
    perform _send_whatsapp(cfg, 'Test from your Relaxo admin: WhatsApp alerts work.', null); n := n + 1;
  end if;
  for em in select trim(x) from unnest(string_to_array(coalesce(cfg ->> 'admin_emails', ''), ',')) x where trim(x) <> '' loop
    perform _send_email(cfg, em, 'Test from your Relaxo admin', '<p>Email alerts work.</p>', null); n := n + 1;
  end loop;
  return n || ' test message(s) sent';
end $$;
