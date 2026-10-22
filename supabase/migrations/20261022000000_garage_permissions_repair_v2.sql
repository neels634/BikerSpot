-- Repair for "Couldn't add the bike. The server refused it (garage permissions)."
-- That message means Postgres answered 42501 "permission denied for table garage_bikes": riders have no
-- insert grant (or no insert policy) on the garage table, so every new bike is refused, with or without photos.
--
-- Why the earlier repair (20261019000100) may not have fixed it: the Supabase SQL Editor runs a script as ONE
-- transaction, and on hosted projects storage.objects belongs to supabase_storage_admin, so changing its policies
-- can fail ("must be owner of table objects"). One failed statement rolls back the whole script, the garage
-- grants included. This version keeps each Storage step in its own block that reports a problem instead of
-- failing, so the garage table part always sticks. It ends with a checklist: every row should say "ok".
--
-- Paste the whole file into the SQL Editor and press Run. Safe to run more than once.

-- ---------------------------------------------------------------------------------------------------------
-- 1. Garage table: photo list column, its check, column-level grants and row level security policies.
-- ---------------------------------------------------------------------------------------------------------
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

-- The app writes only these columns; ids, owners and timestamps stay server-side.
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

-- ---------------------------------------------------------------------------------------------------------
-- 2. Photo files: private ride-photos bucket and its Storage policies. Each step reports instead of failing.
-- ---------------------------------------------------------------------------------------------------------
do $$
begin
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('ride-photos', 'ride-photos', false, 2097152, array['image/jpeg'])
  on conflict (id) do update
    set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
exception when others then
  raise warning 'ride-photos bucket not changed (%). Check it in Storage > Buckets: private, JPEG only, 2 MB.', sqlerrm;
end $$;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and cmd = 'INSERT' and with_check like '%ride-photos%') then
    create policy "riders upload ride photos to their folder" on storage.objects for insert to authenticated
      with check (bucket_id = 'ride-photos' and (storage.foldername(name))[1] = auth.uid()::text);
  end if;
exception when others then
  raise warning 'Storage upload policy not created (%). Add it in Storage > Policies.', sqlerrm;
end $$;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and cmd = 'SELECT' and qual like '%ride-photos%') then
    create policy "ride photos are visible per profile visibility" on storage.objects for select to authenticated
      using (bucket_id = 'ride-photos' and public.can_see_showcase_folder((storage.foldername(name))[1]));
  end if;
exception when others then
  raise warning 'Storage read policy not created (%). Add it in Storage > Policies.', sqlerrm;
end $$;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and cmd = 'DELETE' and qual like '%ride-photos%') then
    create policy "riders delete their ride photos" on storage.objects for delete to authenticated
      using (bucket_id = 'ride-photos' and (storage.foldername(name))[1] = auth.uid()::text);
  end if;
exception when others then
  raise warning 'Storage delete policy not created (%). Add it in Storage > Policies.', sqlerrm;
end $$;

-- PostgREST caches the schema; reload it so the grants and column are used straight away.
notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------------------------------------------
-- 3. Checklist (read-only). Every row should say "ok"; anything else names what is still missing.
-- ---------------------------------------------------------------------------------------------------------
select check_name, case when passed then 'ok' else 'MISSING' end as result from (
  select 1 as n, 'riders can add bikes (insert grant)' as check_name,
    has_column_privilege('authenticated', 'public.garage_bikes', 'bike_id', 'INSERT')
      and has_column_privilege('authenticated', 'public.garage_bikes', 'photo_paths', 'INSERT') as passed
  union all select 2, 'riders can change bike photos (update grant)',
    has_column_privilege('authenticated', 'public.garage_bikes', 'photo_paths', 'UPDATE')
  union all select 3, 'riders can read and remove bikes',
    has_table_privilege('authenticated', 'public.garage_bikes', 'SELECT') and has_table_privilege('authenticated', 'public.garage_bikes', 'DELETE')
  union all select 4, 'garage insert policy',
    exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'garage_bikes' and cmd = 'INSERT')
  union all select 5, 'ride-photos bucket (private, JPEG, 2 MB)',
    exists (select 1 from storage.buckets where id = 'ride-photos' and not public and file_size_limit = 2097152 and allowed_mime_types = array['image/jpeg'])
  union all select 6, 'Storage upload policy for ride-photos',
    exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and cmd = 'INSERT' and with_check like '%ride-photos%')
  union all select 7, 'Storage read policy for ride-photos',
    exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and cmd = 'SELECT' and qual like '%ride-photos%')
) checks order by n;
