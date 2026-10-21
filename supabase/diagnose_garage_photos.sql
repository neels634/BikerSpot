-- Read-only check of everything garage bike photos need. Paste into the Supabase SQL Editor and run;
-- it changes nothing. Every row should say "ok"; anything else names what is missing.
select check_name, case when passed then 'ok' else 'MISSING' end as result from (
  select 'garage_bikes.photo_paths column' as check_name,
    exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'garage_bikes' and column_name = 'photo_paths') as passed
  union all select 'old garage_bikes.photo_path column removed',
    not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'garage_bikes' and column_name = 'photo_path')
  union all select 'insert grant on photo_paths',
    exists (select 1 from information_schema.column_privileges where table_schema = 'public' and table_name = 'garage_bikes' and column_name = 'photo_paths' and grantee = 'authenticated' and privilege_type = 'INSERT')
  union all select 'update grant on photo_paths',
    exists (select 1 from information_schema.column_privileges where table_schema = 'public' and table_name = 'garage_bikes' and column_name = 'photo_paths' and grantee = 'authenticated' and privilege_type = 'UPDATE')
  union all select 'garage insert policy',
    exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'garage_bikes' and cmd = 'INSERT')
  union all select 'ride-photos bucket (private, JPEG, 2 MB)',
    exists (select 1 from storage.buckets where id = 'ride-photos' and not public and file_size_limit = 2097152 and allowed_mime_types = array['image/jpeg'])
  union all select 'Storage upload policy for ride-photos',
    exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and cmd = 'INSERT' and with_check like '%ride-photos%')
  union all select 'Storage read policy for ride-photos',
    exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and cmd = 'SELECT' and qual like '%ride-photos%')
  union all select 'valid_media_paths() function',
    exists (select 1 from pg_proc where proname = 'valid_media_paths')
  union all select 'can_see_showcase_folder() function',
    exists (select 1 from pg_proc where proname = 'can_see_showcase_folder')
) checks;
