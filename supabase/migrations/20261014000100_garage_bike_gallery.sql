-- Several photos per garage bike (up to 6) instead of one. The first photo is the bike's cover.
-- Run after 20261014000000_post_and_bike_photos.sql. Moves any existing single photo into the new list.
-- Files stay in the rider's own folder of the private ride-photos bucket, so they follow profile visibility.

alter table public.garage_bikes
  add column photo_paths text[] not null default '{}'
  check (cardinality(photo_paths) <= 6 and public.valid_media_paths(photo_paths, user_id));

update public.garage_bikes set photo_paths = array[photo_path] where photo_path is not null;

revoke insert (photo_path), update (photo_path) on public.garage_bikes from authenticated;
alter table public.garage_bikes drop column photo_path;

grant insert (photo_paths), update (photo_paths) on public.garage_bikes to authenticated;
