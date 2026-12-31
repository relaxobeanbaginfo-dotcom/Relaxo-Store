-- v12: visitor report for busy days, and the per-order tracking limit from v11. Run once in Supabase → SQL Editor. Safe to run again.
-- Counts up to 200,000 new visits a day (before: 20,000). Visits are kept for 90 days, and never more than about
-- 800,000, so the free database does not fill up. Orders, customers and products are not touched.
do $$
declare
  d text := pg_get_functiondef('public.visit_ping(jsonb)'::regprocedure);
  a text := 'limit 20001) q) > 20000'; b text := 'limit 200001) q) > 200000';
  c text := 'if random() < 0.01 then delete from site_visits where started_at < now() - interval ''365 days''; end if;';
  e text := 'if random() < 0.01 then
      delete from site_visits where started_at < now() - interval ''90 days'';
      if (select c.reltuples from pg_class c where c.oid = ''public.site_visits''::regclass) > 800000 then
        delete from site_visits where id in (select id from site_visits order by started_at limit 5000); end if;
    end if;';
begin
  if position(b in d) > 0 then raise notice 'Already on.';
  elsif position(a in d) = 0 or position(c in d) = 0 then raise exception 'visit_ping looks different from v9. Run v9 first.';
  else execute replace(replace(d, a, b), c, e);
  end if;
end $$;

-- the same order sent twice (lost connection, double tap) is saved once, and an order number already in use is skipped
do $$
declare
  d text := pg_get_functiondef('public.place_order(jsonb)'::regprocedure);
  l text := 'if jsonb_array_length(p -> ''items'') > 50 then raise exception ''Too many items in one order.''; end if;';
  g text := '
  if coalesce(p ->> ''onceKey'', '''') ~ ''^[0-9a-z]{16,40}$'' then
    perform pg_advisory_xact_lock(hashtext(p ->> ''onceKey''));
    if exists (select 1 from orders where created_at > now() - interval ''1 day'' and data ->> ''onceKey'' = p ->> ''onceKey'') then
      return (select data from orders where created_at > now() - interval ''1 day'' and data ->> ''onceKey'' = p ->> ''onceKey'' limit 1);
    end if;
  end if;';
  n text := 'new_id := ''RB'' || nextval(''order_seq'');';
begin
  if position('onceKey' in d) > 0 then raise notice 'Already on.';
  elsif position(l in d) = 0 or position(n in d) = 0 then raise exception 'place_order looks different. Nothing changed.';
  else execute replace(replace(d, l, l || g), n, 'loop ' || n || ' exit when not exists (select 1 from orders where id = new_id); end loop;');
  end if;
end $$;

create or replace function public.track_order(p_id text, p_phone text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_id text := left(upper(trim(coalesce(p_id, ''))), 40);
  p10 text := phone10(p_phone);
  r jsonb;
begin
  if v_id <> '' and (select count(*) from track_fails where ip = 'order:' || v_id and at > now() - interval '15 minutes') >= 15 then
    raise exception 'Too many tries. Please wait 15 minutes and try again.';
  end if;
  if length(p10) = 10 then
    select o.data - 'customer' || jsonb_build_object('customer', jsonb_build_object('name', o.data -> 'customer' ->> 'name'))
      into r
      from orders o
      where o.id = v_id and phone10(o.phone) = p10
      limit 1;
  end if;
  if r is null and v_id <> '' then
    insert into track_fails (ip) values ('order:' || v_id);
    delete from track_fails where at < now() - interval '1 day';
  end if;
  return r;
end $$;

grant execute on function public.track_order(text, text) to anon, authenticated;

create or replace function public.relaxo_version() returns int language sql immutable as $$ select 12 $$;
grant execute on function public.relaxo_version() to anon, authenticated;
