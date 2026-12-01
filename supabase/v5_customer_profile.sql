-- Relaxo v5: customers can see and edit their profile, and add a password if they want one.
alter table public.customers add column if not exists address jsonb not null default '{}'::jsonb;

create or replace function public.customer_orders(p_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare p10 text := _customer_of(p_token); c record;
begin
  if p10 is null then raise exception 'Please sign in again.'; end if;
  select * into c from customers where phone10 = p10;
  return jsonb_build_object(
    'name', c.name, 'phone', c.phone, 'email', c.email, 'address', c.address,
    'hasPassword', c.pass_hash is not null, 'since', c.created_at,
    'orders', coalesce((select jsonb_agg(data order by created_at desc) from orders where phone10(phone) = p10), '[]'::jsonb));
end $$;

create or replace function public.customer_profile_save(p_token text, p_name text, p_email text, p_address jsonb)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare p10 text := _customer_of(p_token);
begin
  if p10 is null then raise exception 'Please sign in again.'; end if;
  if length(trim(coalesce(p_name, ''))) = 0 then raise exception 'Enter your name.'; end if;
  if coalesce(p_email, '') <> '' and p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'That email address does not look right.'; end if;
  update customers set name = left(trim(p_name), 80), email = left(trim(coalesce(p_email, '')), 120),
    address = jsonb_build_object('division', left(coalesce(p_address ->> 'division', ''), 40), 'district', left(coalesce(p_address ->> 'district', ''), 40),
      'upazila', left(coalesce(p_address ->> 'upazila', ''), 60), 'address', left(coalesce(p_address ->> 'address', ''), 300))
  where phone10 = p10;
end $$;

-- Add a password (no old one needed the first time) or change it.
create or replace function public.customer_set_password(p_token text, p_old text, p_new text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare p10 text := _customer_of(p_token); c record;
begin
  if p10 is null then raise exception 'Please sign in again.'; end if;
  if length(coalesce(p_new, '')) < 6 then raise exception 'Choose a password of at least 6 characters.'; end if;
  select * into c from customers where phone10 = p10;
  if c.pass_hash is not null and c.pass_hash <> crypt(coalesce(p_old, ''), c.pass_hash) then raise exception 'Your current password is not right.'; end if;
  update customers set pass_hash = crypt(p_new, gen_salt('bf')) where phone10 = p10;
end $$;

create or replace function public.customer_remove_password(p_token text, p_old text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare p10 text := _customer_of(p_token); c record;
begin
  if p10 is null then raise exception 'Please sign in again.'; end if;
  select * into c from customers where phone10 = p10;
  if c.pass_hash is not null and c.pass_hash <> crypt(coalesce(p_old, ''), c.pass_hash) then raise exception 'Your current password is not right.'; end if;
  update customers set pass_hash = null where phone10 = p10;
end $$;

-- Sign in with phone + password (for customers who added one).
create or replace function public.customer_login(p_phone text, p_password text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare p10 text := phone10(p_phone); c record;
begin
  select * into c from customers where phone10 = p10;
  if not found or c.pass_hash is null then raise exception 'This number has no password. Sign in with one of your order numbers instead.'; end if;
  if c.locked_until is not null and c.locked_until > now() then raise exception 'Too many wrong tries. Please wait 15 minutes, or contact us.'; end if;
  if c.pass_hash <> crypt(coalesce(p_password, ''), c.pass_hash) then
    update customers set fails = fails + 1, locked_until = case when fails + 1 >= 8 then now() + interval '15 minutes' end where phone10 = p10;
    raise exception 'Wrong mobile number or password.';
  end if;
  update customers set fails = 0, locked_until = null, last_login = now() where phone10 = p10;
  return jsonb_build_object('token', _new_session(p10), 'name', c.name, 'phone', c.phone, 'email', c.email);
end $$;

grant execute on function public.customer_profile_save(text, text, text, jsonb) to anon, authenticated;
grant execute on function public.customer_remove_password(text, text) to anon, authenticated;
