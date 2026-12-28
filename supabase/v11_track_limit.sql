-- v11: order tracking limit per order (run once in Supabase → SQL Editor).
-- The store now reaches the database through its own address, so all visitors arrive from one internet address.
-- The limit on wrong tries is therefore counted per order number: 15 wrong phone numbers pause that order for 15 minutes.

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
