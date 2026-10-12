-- Notifications: written only by database triggers when something happens to a rider's posts, follows,
-- communities, tours or bookings. Riders can read, mark read and delete their own; nobody can write them.
-- Run after 20261013000000_organizer_verification.sql.

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade, -- who is notified
  actor_id uuid references public.profiles (id) on delete cascade,         -- who did it (null: BikerSpot)
  type text not null check (type in (
    'like', 'comment', 'follow', 'join_request', 'join_approved',
    'booking', 'booking_cancelled', 'tour_cancelled', 'organizer_verified'
  )),
  post_id uuid references public.posts (id) on delete cascade,
  community_id uuid references public.communities (id) on delete cascade,
  tour_id uuid references public.tours (id) on delete cascade,
  booking_ref text,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

revoke all on public.notifications from anon, authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

alter table public.notifications enable row level security;
create policy "riders read their notifications" on public.notifications for select to authenticated using (user_id = auth.uid());
create policy "riders mark their notifications read" on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "riders delete their notifications" on public.notifications for delete to authenticated using (user_id = auth.uid());

-- One helper so every trigger skips self-notifications and doesn't stack duplicates of the same unread event.
create function public.notify(recipient uuid, actor uuid, kind text, post uuid default null, community uuid default null, tour uuid default null, ref text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if recipient is null or recipient = actor then return; end if;
  if exists (
    select 1 from public.notifications
     where user_id = recipient and actor_id is not distinct from actor and type = kind and read_at is null
       and post_id is not distinct from post and community_id is not distinct from community
       and tour_id is not distinct from tour and booking_ref is not distinct from ref
  ) then return; end if;
  insert into public.notifications (user_id, actor_id, type, post_id, community_id, tour_id, booking_ref)
  values (recipient, actor, kind, post, community, tour, ref);
end $$;
revoke all on function public.notify(uuid, uuid, text, uuid, uuid, uuid, text) from public, anon, authenticated;

-- Likes and follows: notify on the first like/follow; taking it back removes the unread notification.
create function public.notify_like() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.notify((select author_id from public.posts where id = new.post_id), new.user_id, 'like', new.post_id);
  else
    delete from public.notifications where type = 'like' and post_id = old.post_id and actor_id = old.user_id and read_at is null;
  end if;
  return null;
end $$;
create trigger post_likes_notify after insert or delete on public.post_likes for each row execute function public.notify_like();

create function public.notify_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.notify((select author_id from public.posts where id = new.post_id), new.author_id, 'comment', new.post_id);
  return null;
end $$;
create trigger comments_notify after insert on public.comments for each row execute function public.notify_comment();

create function public.notify_follow() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.notify(new.followee_id, new.follower_id, 'follow');
  else
    delete from public.notifications where type = 'follow' and user_id = old.followee_id and actor_id = old.follower_id and read_at is null;
  end if;
  return null;
end $$;
create trigger follows_notify after insert or delete on public.follows for each row execute function public.notify_follow();

-- Private communities: the owner hears about join requests; the rider hears when they're let in.
create function public.notify_membership() returns trigger
language plpgsql security definer set search_path = '' as $$
declare owner uuid := (select owner_id from public.communities where id = new.community_id);
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    perform public.notify(owner, new.user_id, 'join_request', null, new.community_id);
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'active' then
    perform public.notify(new.user_id, owner, 'join_approved', null, new.community_id);
    delete from public.notifications where type = 'join_request' and community_id = new.community_id and actor_id = new.user_id;
  end if;
  return null;
end $$;
create trigger community_members_notify after insert or update on public.community_members
for each row execute function public.notify_membership();

-- Bookings: organizers hear about new bookings and rider cancellations; riders hear when a tour is cancelled.
create function public.notify_booking() returns trigger
language plpgsql security definer set search_path = '' as $$
declare organizer uuid := (select owner_id from public.tours where id = new.tour_id);
begin
  if tg_op = 'INSERT' and new.status = 'confirmed' then
    perform public.notify(organizer, new.user_id, 'booking', null, null, new.tour_id, new.ref);
  elsif tg_op = 'UPDATE' and old.status = 'confirmed' and new.status = 'cancelled' then
    if new.cancel_reason = 'organizer' then
      perform public.notify(new.user_id, organizer, 'tour_cancelled', null, null, new.tour_id, new.ref);
    else
      perform public.notify(organizer, new.user_id, 'booking_cancelled', null, null, new.tour_id, new.ref);
    end if;
  end if;
  return null;
end $$;
create trigger bookings_notify after insert or update on public.bookings for each row execute function public.notify_booking();

create function public.notify_organizer_verified() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.verified_at is null and new.verified_at is not null then
    perform public.notify(new.owner_id, null, 'organizer_verified');
  end if;
  return null;
end $$;
create trigger organizers_notify_verified after update on public.organizers
for each row execute function public.notify_organizer_verified();
