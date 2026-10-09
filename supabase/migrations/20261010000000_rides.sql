-- Ride log: the rides each rider records. Stats, Bike Passport stamps and badges are derived from these in the app.
-- Run after 20261009000000_community.sql (it uses public.profiles and public.follows).

create table public.rides (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  route_id text check (char_length(route_id) <= 80),
  title text not null check (char_length(trim(title)) between 1 and 80),
  ridden_on date not null check (ridden_on <= current_date + 1), -- +1 day of slack for riders ahead of UTC
  km numeric(7, 1) not null check (km > 0 and km <= 5000),
  hours numeric(5, 2) check (hours > 0 and hours <= 240),
  bike_id text check (char_length(bike_id) <= 60),
  -- Only the backend may raise verification (GPS, destination check, review); rides logged in the app are 'manual'.
  verification text not null default 'manual' check (verification in ('manual', 'destination', 'gps', 'reviewed')),
  completed boolean not null default true,
  visibility text not null default 'public' check (visibility in ('public', 'followers', 'private')),
  notes text not null default '' check (char_length(notes) <= 1000),
  created_at timestamptz not null default now()
);
create index rides_user_idx on public.rides (user_id, ridden_on desc);

revoke all on public.rides from anon, authenticated;
grant select on public.rides to authenticated;
grant insert (route_id, title, ridden_on, km, hours, bike_id, completed, visibility, notes) on public.rides to authenticated;
grant update (route_id, title, ridden_on, km, hours, bike_id, completed, visibility, notes) on public.rides to authenticated;
grant delete on public.rides to authenticated;

alter table public.rides enable row level security;

-- Public rides are visible to every signed-in rider, follower-only rides to the rider's followers, private ones to the rider.
create policy "riders see rides they are allowed to" on public.rides for select to authenticated
  using (
    user_id = auth.uid()
    or visibility = 'public'
    or (visibility = 'followers' and exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = rides.user_id))
  );
create policy "riders log their own rides" on public.rides for insert to authenticated
  with check (user_id = auth.uid());
create policy "riders edit their own rides" on public.rides for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "riders delete their own rides" on public.rides for delete to authenticated
  using (user_id = auth.uid());
