-- Repair for "You don't have permission to do that." when adding garage bike photos.
-- Restores what 20261013000200_garage_photos.sql, 20261014000100_garage_bike_gallery.sql and
-- 20261019000000_photo_storage_repair.sql intended, whatever state an earlier partial run left behind:
--   * garage_bikes.photo_paths exists (moving an old single photo_path into it once), with its check,
--   * riders may insert/update exactly the garage columns the app writes (column-level grants),
--   * the garage row level security policies,
--   * the private ride-photos bucket and its Storage policies (riders write only to their own folder).
-- Either missing grant or policy produces that message: a missing Storage insert policy refuses the upload
-- ("new row violates row-level security policy"), a missing photo_paths grant refuses the bike row (42501).
-- Safe to run more than once; on a correctly set-up project it changes nothing.
-- Needs public.valid_media_paths() and public.can_see_showcase_folder() from the earlier migrations.

alter table public.garage_bikes add column if not exists photo_paths text[] not null default '{}';

do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'garage_bikes' and column_name = 'photo_path') then
    update public.garage_bikes set photo_paths = array[photo_path] where photo_path is not null and photo_paths = '{}';
    alter table public.garage_bikes drop column photo_path;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.garage_bikes'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%photo_paths%'
  ) then
    alter table public.garage_bikes add constraint garage_bikes_photo_paths_check
      check (cardinality(photo_paths) <= 6 and public.valid_media_paths(photo_paths, user_id));
  end if;
end $$;

-- Column-level grants: the app writes only these columns; ids, owners and timestamps stay server-side.
grant select, delete on public.garage_bikes to authenticated;
grant insert (bike_id, status, year, nickname, mods, photo_paths) on public.garage_bikes to authenticated;
grant update (bike_id, status, year, nickname, mods, photo_paths) on public.garage_bikes to authenticated;

alter table public.garage_bikes enable row level security;
drop policy if exists "garage is visible per profile visibility" on public.garage_bikes;
drop policy if exists "riders add to their garage" on public.garage_bikes;
drop policy if exists "riders edit their garage" on public.garage_bikes;
drop policy if exists "riders remove from their garage" on public.garage_bikes;
create policy "garage is visible per profile visibility" on public.garage_bikes for select to authenticated using (public.can_see_showcase(user_id));
create policy "riders add to their garage" on public.garage_bikes for insert to authenticated with check (user_id = auth.uid());
create policy "riders edit their garage" on public.garage_bikes for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "riders remove from their garage" on public.garage_bikes for delete to authenticated using (user_id = auth.uid());

-- Photo files: private bucket, JPEG only, 2 MB (the app re-encodes and shrinks photos first).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ride-photos', 'ride-photos', false, 2097152, array['image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "riders upload ride photos to their folder" on storage.objects;
drop policy if exists "ride photos are visible per profile visibility" on storage.objects;
drop policy if exists "riders delete their ride photos" on storage.objects;
create policy "riders upload ride photos to their folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'ride-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "ride photos are visible per profile visibility" on storage.objects for select to authenticated
  using (bucket_id = 'ride-photos' and public.can_see_showcase_folder((storage.foldername(name))[1]));
create policy "riders delete their ride photos" on storage.objects for delete to authenticated
  using (bucket_id = 'ride-photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- PostgREST caches the schema; reload it so a newly added column is visible straight away.
notify pgrst, 'reload schema';
