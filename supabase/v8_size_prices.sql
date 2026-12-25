-- v8: each size or colour can have its own price (run once in Supabase → SQL Editor).
-- place_order keeps every check it had; it now reads the price of the chosen option,
-- and uses the product's price when the option has none. Safe to run again.
do $$
declare
  d text := pg_get_functiondef('public.place_order(jsonb)'::regprocedure);
  old_line text := 'price := (prod ->> ''price'')::int;';
  new_line text := 'price := coalesce(nullif((var ->> ''price'')::int, 0), (prod ->> ''price'')::int);';
begin
  if position(new_line in d) > 0 then
    raise notice 'Size prices are already on.';
  elsif position(old_line in d) = 0 then
    raise exception 'place_order looks different from v6. Nothing was changed.';
  else
    execute replace(d, old_line, new_line);
  end if;
end $$;

create or replace function public.relaxo_version() returns int language sql immutable as $$ select 8 $$;
grant execute on function public.relaxo_version() to anon, authenticated;
