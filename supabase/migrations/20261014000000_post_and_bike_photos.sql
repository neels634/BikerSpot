-- Photos on community posts (up to 4) and one photo per garage bike.
-- Run after 20261013000200_garage_photos.sql (it uses garage_bikes and the ride-photos bucket from there).
--
-- Files live in private Storage buckets and are shown through short-lived signed links, never public URLs:
--   post-images  readable by riders who can see a post that uses the file (so private-community photos stay private)
--   ride-photos  (existing) garage bike photos join ride photos here and follow the owner's profile visibility
-- Rows store only the object path, always inside the uploader's own folder: "<user id>/<random uuid>.jpg".
-- The app re-encodes every photo before upload, which strips EXIF metadata such as GPS position.

-- True when every path is a JPEG with a random name in the given rider's folder. Used by check constraints below.
create function public.valid_media_paths(paths text[], owner uuid) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(bool_and(p ~ ('^' || owner::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$')), true)
    from unnest(paths) as p
$$;

-- ---------------------------------------------------------------------------------------------------------
-- Post photos: up to 4 per post, only the author's own files. A post may now be photos only (no text).
-- ---------------------------------------------------------------------------------------------------------

alter table public.posts add column images text[] not null default '{}';
alter table public.posts
  add constraint posts_images_check check (cardinality(images) <= 4 and public.valid_media_paths(images, author_id));
alter table public.posts drop constraint posts_content_check;
alter table public.posts
  add constraint posts_content_check check (
    char_length(trim(content)) <= 500 and (char_length(trim(content)) >= 1 or cardinality(images) >= 1)
  );
-- The Storage read policy below looks posts up by file path.
create index posts_images_idx on public.posts using gin (images);

grant insert (images) on public.posts to authenticated;

-- ---------------------------------------------------------------------------------------------------------
-- Garage bike photo: one optional photo per bike, in the owner's folder of the ride-photos bucket.
-- ---------------------------------------------------------------------------------------------------------

alter table public.garage_bikes
  add column photo_path text check (photo_path is null or public.valid_media_paths(array[photo_path], user_id));

grant insert (photo_path), update (photo_path) on public.garage_bikes to authenticated;

-- ---------------------------------------------------------------------------------------------------------
-- Storage: private post-images bucket. JPEG only (the app re-encodes), 2 MB max.
-- ---------------------------------------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-images', 'post-images', false, 2097152, array['image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "riders upload post images to their folder" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'post-images'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
    and name ~ '^[0-9a-f-]{36}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
  );

-- Own files (needed to preview right after upload and to delete), plus files used by a post the rider can see.
-- The posts subquery runs with the rider's own permissions, so the posts row level security (private communities,
-- hidden posts) decides which photos are readable.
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
