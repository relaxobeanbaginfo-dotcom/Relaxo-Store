-- v10: customers can add up to 3 photos to a review. Run once in Supabase → SQL Editor. Safe to run again.
-- Photos go to their own "reviews" folder: JPG only, at most 600 KB each, at most 600 files a day.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('reviews', 'reviews', true, 614400, array['image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = 614400, allowed_mime_types = array['image/jpeg'];

create or replace function public.review_photo_ok(p_name text) returns boolean
language sql stable security definer set search_path = public, storage as $$
  select p_name ~ '^[0-9a-z]{12,40}/[1-3](-s)?\.jpg$'
    and (select count(*) from (select 1 from storage.objects where bucket_id = 'reviews' and created_at > now() - interval '1 day' limit 601) q) < 600;
$$;
revoke all on function public.review_photo_ok(text) from public;
grant execute on function public.review_photo_ok(text) to anon, authenticated;

drop policy if exists reviews_customer_insert on storage.objects;
create policy reviews_customer_insert on storage.objects for insert to anon, authenticated with check (bucket_id = 'reviews' and public.review_photo_ok(name));
drop policy if exists reviews_staff_read on storage.objects;
create policy reviews_staff_read on storage.objects for select to authenticated using (bucket_id = 'reviews' and public.is_staff());
drop policy if exists reviews_staff_delete on storage.objects;
create policy reviews_staff_delete on storage.objects for delete to authenticated using (bucket_id = 'reviews' and public.is_staff());

create or replace function public.relaxo_version() returns int language sql immutable as $$ select 10 $$;
grant execute on function public.relaxo_version() to anon, authenticated;
