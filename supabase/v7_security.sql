-- v7: safer order tracking (run once in Supabase → SQL Editor).
-- Before: an order could be looked up with the order number and only the last 4 digits of the phone,
-- with no limit on tries. Now the full mobile number must match, and an address that makes
-- 15 wrong tries in 15 minutes is paused for 15 minutes. Correct lookups are never limited.

create table if not exists public.track_fails (
  id bigserial primary key,
  ip text not null,
  at timestamptz not null default now()
);
create index if not exists track_fails_ip_at on public.track_fails (ip, at);
alter table public.track_fails enable row level security;
revoke all on public.track_fails from anon, authenticated;

create or replace function public.track_order(p_id text, p_phone text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  hdr json := nullif(current_setting('request.headers', true), '')::json;
  v_ip text;
  p10 text := phone10(p_phone);
  r jsonb;
begin
  v_ip := trim(split_part(coalesce(hdr ->> 'cf-connecting-ip', hdr ->> 'x-forwarded-for', ''), ',', 1));
  if v_ip <> '' and (select count(*) from track_fails where ip = v_ip and at > now() - interval '15 minutes') >= 15 then
    raise exception 'Too many tries. Please wait 15 minutes and try again.';
  end if;
  if length(p10) = 10 then
    select o.data - 'customer' || jsonb_build_object('customer', jsonb_build_object('name', o.data -> 'customer' ->> 'name'))
      into r
      from orders o
      where o.id = upper(trim(coalesce(p_id, ''))) and phone10(o.phone) = p10
      limit 1;
  end if;
  if r is null and v_ip <> '' then
    insert into track_fails (ip) values (v_ip);
    delete from track_fails where at < now() - interval '1 day';
  end if;
  return r;
end $$;

grant execute on function public.track_order(text, text) to anon, authenticated;
