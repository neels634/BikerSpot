-- Repair for photo uploads: makes sure both private photo buckets and their Storage policies exist with the right
-- settings. Safe to run more than once, and changes nothing on a project where the earlier migrations applied cleanly.
-- Needed because 20261013000200_garage_photos.sql created ride-photos with "on conflict do nothing", so a bucket
-- made earlier by hand (public, other file types, smaller size limit) kept its old settings, and a partly-run
-- script can leave the bucket or a policy missing. Either one makes every photo upload fail.
-- Run after 20261014000000_post_and_bike_photos.sql (it uses can_see_showcase_folder() and public.posts).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ride-photos', 'ride-photos', false, 2097152, array['image/jpeg']),
       ('post-images', 'post-images', false, 2097152, array['image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- ride-photos: garage and profile photos, readable per the owner's profile visibility (same rules as before).
drop policy if exists "riders upload ride photos to their folder" on storage.objects;
drop policy if exists "ride photos are visible per profile visibility" on storage.objects;
drop policy if exists "riders delete their ride photos" on storage.objects;
create policy "riders upload ride photos to their folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'ride-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "ride photos are visible per profile visibility" on storage.objects for select to authenticated
  using (bucket_id = 'ride-photos' and public.can_see_showcase_folder((storage.foldername(name))[1]));
create policy "riders delete their ride photos" on storage.objects for delete to authenticated
  using (bucket_id = 'ride-photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- post-images: readable by the uploader and by riders who can see a post that uses the photo (same rules as before).
drop policy if exists "riders upload post images to their folder" on storage.objects;
drop policy if exists "post images are visible with their post" on storage.objects;
drop policy if exists "riders delete their post images" on storage.objects;
create policy "riders upload post images to their folder" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'post-images'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
    and name ~ '^[0-9a-f-]{36}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
  );
create policy "post images are visible with their post" on storage.objects for select to authenticated
  using (
    bucket_id = 'post-images'
    and (
      (storage.foldername(name))[1] = (select auth.uid()::text)
      or exists (select 1 from public.posts p where p.images @> array[name])
    )
  );
create policy "riders delete their post images" on storage.objects for delete to authenticated
  using (bucket_id = 'post-images' and (storage.foldername(name))[1] = (select auth.uid()::text));
