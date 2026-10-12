-- Garage, ride highlights and ride photos move from the device to the backend, so they follow the rider across
-- devices and other riders can see them. Who can see them is the rider's profile visibility (public, followers
-- only, private). Photos are files in the private Storage bucket `ride-photos`, under a folder named after the
-- rider's id; the app shows them through short-lived signed URLs.
-- Run after 20261012000000_profile_details.sql. Needs Supabase Storage (every hosted project has it).

alter table public.profiles
  add column profile_visibility text not null default 'public' check (profile_visibility in ('public', 'followers', 'private'));
grant update (profile_visibility) on public.profiles to authenticated;

-- Can the current rider see this rider's garage, highlights and photos?
create function public.can_see_showcase(owner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select owner = auth.uid() or exists (
    select 1 from public.profiles p
     where p.id = owner
       and (p.profile_visibility = 'public'
            or (p.profile_visibility = 'followers' and exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = owner)))
  )
$$;

-- Same check for a Storage folder name; anything that isn't a rider id is not visible.
create function public.can_see_showcase_folder(folder text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when folder ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then public.can_see_showcase(folder::uuid) else false end
$$;

-- Caps so one account can't fill the database.
create function public.check_showcase_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n int; cap int := tg_argv[0]::int;
begin
  execute format('select count(*) from public.%I where user_id = $1', tg_table_name) into n using new.user_id;
  if n >= cap then
    raise exception 'You can have at most % of these.', cap using errcode = 'P0001', hint = 'limit';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------------------------------------------
-- Garage
-- ---------------------------------------------------------------------------------------------------------

create table public.garage_bikes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  bike_id text not null check (char_length(bike_id) between 1 and 60), -- id from the app's bike catalogue
  status text not null check (status in ('owned', 'ridden', 'dream')),
  year int check (year between 1950 and 2100),
  nickname text not null default '' check (char_length(nickname) <= 40),
  mods text not null default '' check (char_length(mods) <= 300),
  created_at timestamptz not null default now()
);
create index garage_bikes_user_idx on public.garage_bikes (user_id, created_at);
create trigger garage_bikes_limit before insert on public.garage_bikes for each row execute function public.check_showcase_limit('30');

-- ---------------------------------------------------------------------------------------------------------
-- Highlights: best ride, worst ride, dream ride (one of each)
-- ---------------------------------------------------------------------------------------------------------

create table public.ride_highlights (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('best', 'worst', 'dream')),
  title text not null check (char_length(trim(title)) between 1 and 80),
  description text not null default '' check (char_length(description) <= 300),
  location text not null default '' check (char_length(location) <= 60),
  ride_id uuid references public.rides (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind)
);

-- ---------------------------------------------------------------------------------------------------------
-- Photos
-- ---------------------------------------------------------------------------------------------------------

create table public.ride_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  path text not null unique check (char_length(path) <= 200),
  caption text not null default '' check (char_length(caption) <= 140),
  created_at timestamptz not null default now(),
  check (split_part(path, '/', 1) = user_id::text)
);
create index ride_photos_user_idx on public.ride_photos (user_id, created_at desc);
create trigger ride_photos_limit before insert on public.ride_photos for each row execute function public.check_showcase_limit('60');

-- ---------------------------------------------------------------------------------------------------------
-- Grants and row level security
-- ---------------------------------------------------------------------------------------------------------

revoke all on public.garage_bikes, public.ride_highlights, public.ride_photos from anon, authenticated;
grant select, delete on public.garage_bikes, public.ride_highlights, public.ride_photos to authenticated;
grant insert (bike_id, status, year, nickname, mods) on public.garage_bikes to authenticated;
grant update (bike_id, status, year, nickname, mods) on public.garage_bikes to authenticated;
grant insert (kind, title, description, location, ride_id) on public.ride_highlights to authenticated;
grant update (title, description, location, ride_id, updated_at) on public.ride_highlights to authenticated;
grant insert (path, caption) on public.ride_photos to authenticated;
grant update (caption) on public.ride_photos to authenticated;

alter table public.garage_bikes enable row level security;
alter table public.ride_highlights enable row level security;
alter table public.ride_photos enable row level security;

create policy "garage is visible per profile visibility" on public.garage_bikes for select to authenticated using (public.can_see_showcase(user_id));
create policy "riders add to their garage" on public.garage_bikes for insert to authenticated with check (user_id = auth.uid());
create policy "riders edit their garage" on public.garage_bikes for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "riders remove from their garage" on public.garage_bikes for delete to authenticated using (user_id = auth.uid());

-- A highlight can only point at one of the rider's own rides.
create policy "highlights are visible per profile visibility" on public.ride_highlights for select to authenticated using (public.can_see_showcase(user_id));
create policy "riders add highlights" on public.ride_highlights for insert to authenticated
  with check (user_id = auth.uid() and (ride_id is null or exists (select 1 from public.rides r where r.id = ride_id and r.user_id = auth.uid())));
create policy "riders edit highlights" on public.ride_highlights for update to authenticated using (user_id = auth.uid())
  with check (user_id = auth.uid() and (ride_id is null or exists (select 1 from public.rides r where r.id = ride_id and r.user_id = auth.uid())));
create policy "riders remove highlights" on public.ride_highlights for delete to authenticated using (user_id = auth.uid());

create policy "photos are visible per profile visibility" on public.ride_photos for select to authenticated using (public.can_see_showcase(user_id));
create policy "riders add photos" on public.ride_photos for insert to authenticated with check (user_id = auth.uid());
create policy "riders edit captions" on public.ride_photos for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "riders remove photos" on public.ride_photos for delete to authenticated using (user_id = auth.uid());

-- ---------------------------------------------------------------------------------------------------------
-- Storage bucket for photo files: private, JPEG only (the app resizes and re-encodes), 2 MB max
-- ---------------------------------------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ride-photos', 'ride-photos', false, 2097152, array['image/jpeg'])
on conflict (id) do nothing;

create policy "riders upload ride photos to their folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'ride-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "ride photos are visible per profile visibility" on storage.objects for select to authenticated
  using (bucket_id = 'ride-photos' and public.can_see_showcase_folder((storage.foldername(name))[1]));
create policy "riders delete their ride photos" on storage.objects for delete to authenticated
  using (bucket_id = 'ride-photos' and (storage.foldername(name))[1] = auth.uid()::text);
