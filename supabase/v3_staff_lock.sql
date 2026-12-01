-- Relaxo v3: only emails on the staff list can create a staff login.
-- Anyone else who tries "Create your password" is refused by the database itself.
create or replace function public.only_staff_signup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.staff s where lower(s.email) = lower(new.email)) then
    raise exception 'This email is not on the staff list.';
  end if;
  return new;
end $$;
drop trigger if exists only_staff_signup on auth.users;
create trigger only_staff_signup before insert on auth.users for each row execute function public.only_staff_signup();
