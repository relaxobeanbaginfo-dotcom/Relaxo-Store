-- v9: visitor report (where visitors come from, time on the site, who ordered, who left at checkout)
-- and hidden products cannot be ordered. Run once in Supabase → SQL Editor. Safe to run again.
create table if not exists public.site_visits (
  id text primary key, visitor text not null, src text not null, campaign text not null default '', device text not null default '',
  entry text not null default '', started_at timestamptz not null default now(), last_at timestamptz not null default now(),
  secs int not null default 0, pages int not null default 1, products int not null default 0,
  cart boolean not null default false, checkout boolean not null default false, draft_id text, order_id text
);
create index if not exists site_visits_started_idx on public.site_visits (started_at);
create unique index if not exists site_visits_order_idx on public.site_visits (order_id) where order_id is not null;
alter table public.site_visits enable row level security;
revoke all on public.site_visits from anon, authenticated; -- read only through visit_report, by staff

create or replace function public.visit_ping(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  vid text := coalesce(p ->> 'id', ''); who text := coalesce(p ->> 'visitor', ''); s text := coalesce(p ->> 'src', '');
  sec int := case when p ->> 'secs' ~ '^[0-9]{1,6}$' then least((p ->> 'secs')::int, 14400) else 0 end;
  pg int := case when p ->> 'pages' ~ '^[0-9]{1,5}$' then least((p ->> 'pages')::int, 999) else 1 end;
  pr int := case when p ->> 'products' ~ '^[0-9]{1,5}$' then least((p ->> 'products')::int, 999) else 0 end;
  oid text := nullif(p ->> 'order', '');
begin
  if vid !~ '^[a-z0-9]{10,40}$' or who !~ '^[a-z0-9]{10,40}$' then return; end if;
  if s not in ('fb_ad', 'fb', 'google', 'direct', 'other_ad', 'other') then s := 'other'; end if;
  if oid is not null and (not exists (select 1 from orders where id = oid and created_at > now() - interval '1 day')
    or exists (select 1 from site_visits where order_id = oid and id <> vid)) then oid := null; end if;
  if not exists (select 1 from site_visits where id = vid) then
    if (select count(*) from (select 1 from site_visits where started_at > now() - interval '1 day' limit 20001) q) > 20000 then return; end if; -- flood guard
    if random() < 0.01 then delete from site_visits where started_at < now() - interval '365 days'; end if;
  end if;
  insert into site_visits as v (id, visitor, src, campaign, device, entry, secs, pages, products, cart, checkout, draft_id, order_id)
    values (vid, who, s, left(coalesce(p ->> 'campaign', ''), 80), left(coalesce(p ->> 'device', ''), 12), left(coalesce(p ->> 'entry', ''), 80), sec, pg, pr,
      coalesce(p ->> 'cart', '') = 'true', coalesce(p ->> 'checkout', '') = 'true', left(p ->> 'draft', 80), oid)
  on conflict (id) do update set last_at = now(), secs = greatest(v.secs, excluded.secs), pages = greatest(v.pages, excluded.pages),
    products = greatest(v.products, excluded.products), cart = v.cart or excluded.cart, checkout = v.checkout or excluded.checkout,
    draft_id = coalesce(excluded.draft_id, v.draft_id), order_id = coalesce(v.order_id, excluded.order_id)
    where v.last_at > now() - interval '12 hours' and v.visitor = excluded.visitor;
end $$;
revoke all on function public.visit_ping(jsonb) from public;
grant execute on function public.visit_ping(jsonb) to anon, authenticated;

create or replace function public.visit_report(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare a timestamptz := p_from::timestamp at time zone 'Asia/Dhaka'; b timestamptz := (p_to + 1)::timestamp at time zone 'Asia/Dhaka'; r jsonb;
begin
  if not coalesce(public.staff_role() in ('Owner', 'Manager'), false) then raise exception 'Only the owner or a manager can see this report.'; end if;
  if p_to < p_from or p_to - p_from > 366 then raise exception 'Choose a period of up to one year.'; end if;
  with v as materialized (
    select x.*, (o.id is not null) as bought, coalesce((o.data ->> 'total')::numeric, 0) as amount
    from site_visits x left join orders o on o.id = x.order_id and o.status <> 'Cancelled'
    where x.started_at >= a and x.started_at < b
  ), web as materialized (
    select o.id, o.phone, o.status, o.data, o.created_at, x.src, x.campaign, x.secs, x.pages from orders o left join site_visits x on x.order_id = o.id
    where o.created_at >= a and o.created_at < b and coalesce(o.data ->> 'channel', 'Web') = 'Web'
  ), gone as materialized (
    select d.*, x.src, x.campaign, x.secs from checkout_drafts d
    left join lateral (select * from site_visits y where y.draft_id = d.session_id order by y.last_at desc limit 1) x on true
    where d.updated_at >= a and d.updated_at < b and d.updated_at < now() - interval '15 minutes' and d.status in ('open', 'contacted')
  )
  select jsonb_build_object(
    'totals', (select jsonb_build_object('visits', count(*), 'visitors', count(distinct visitor), 'secs', coalesce(round(avg(secs)), 0), 'pages', coalesce(round(avg(pages), 1), 0),
      'viewed', count(*) filter (where products > 0), 'cart', count(*) filter (where cart or checkout or bought), 'checkout', count(*) filter (where checkout or bought), 'orders', count(*) filter (where bought), 'sales', coalesce(sum(amount), 0),
      'mobile', count(*) filter (where device = 'phone')) from v),
    'sources', (select coalesce(jsonb_agg(q order by q.visits desc), '[]') from (select src, count(*) visits, count(distinct visitor) visitors, round(avg(secs)) secs, count(*) filter (where cart or checkout or bought) cart,
      count(*) filter (where checkout or bought) checkout, count(*) filter (where bought) orders, sum(amount) sales from v group by src) q),
    'campaigns', (select coalesce(jsonb_agg(q order by q.sales desc, q.visits desc), '[]') from (select campaign, count(*) visits, round(avg(secs)) secs, count(*) filter (where checkout or bought) checkout, count(*) filter (where bought) orders, sum(amount) sales
      from v where src = 'fb_ad' group by campaign order by count(*) desc limit 30) q),
    'days', (select coalesce(jsonb_agg(q order by q.day), '[]') from (select (started_at at time zone 'Asia/Dhaka')::date as day, count(*) visits, count(*) filter (where src in ('fb_ad', 'other_ad')) ads, count(*) filter (where bought) orders from v group by 1) q),
    'buyers', (select coalesce(jsonb_agg(q), '[]') from (select id, phone, status, data -> 'customer' ->> 'name' as name, (data ->> 'total')::numeric as total, data -> 'items' as items, created_at as at, coalesce(src, '') src, campaign, secs, pages from web order by created_at desc limit 200) q),
    'left', (select coalesce(jsonb_agg(q), '[]') from (select session_id, name, phone, status, data -> 'items' as items, data ->> 'total' as total, updated_at as at, coalesce(src, '') src, campaign, secs from gone order by updated_at desc limit 200) q),
    'since', (select min(started_at) from site_visits)
  ) into r;
  return r;
end $$;
revoke all on function public.visit_report(date, date) from public, anon;
grant execute on function public.visit_report(date, date) to authenticated;

-- hidden products cannot be ordered, even from an old open page
do $$
declare
  d text := pg_get_functiondef('public.place_order(jsonb)'::regprocedure);
  l text := 'price := coalesce(nullif((var ->> ''price'')::int, 0), (prod ->> ''price'')::int);';
  g text := 'if coalesce(prod ->> ''hidden'', '''') = ''true'' then raise exception ''% is not available right now.'', prod ->> ''name''; end if; ';
begin
  if position(g in d) > 0 then raise notice 'Already on.';
  elsif position(l in d) = 0 then raise exception 'place_order looks different from v8. Run v8 first.';
  else execute replace(d, l, g || l);
  end if;
end $$;

create or replace function public.relaxo_version() returns int language sql immutable as $$ select 9 $$;
grant execute on function public.relaxo_version() to anon, authenticated;
