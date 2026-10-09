-- BikerSpot community backend: rider profiles, communities, posts, comments, likes, follows and reports.
--
-- Security model: every table has row level security. Clients (the anon/authenticated roles) only get the
-- columns they may write through column grants, so counters, ownership, slugs and categories are always
-- set by the database, never by the app. Counters are maintained by triggers.

-- ---------------------------------------------------------------------------------------------------------
-- Profiles (one per auth user, created automatically on sign-up)
-- ---------------------------------------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_.]{3,20}$'),
  display_name text not null check (char_length(trim(display_name)) between 1 and 40),
  bio text not null default '' check (char_length(bio) <= 120),
  location text not null default '' check (char_length(location) <= 60),
  hue int not null default floor(random() * 360)::int check (hue between 0 and 359),
  created_at timestamptz not null default now()
);

-- Sign-up passes { username, display_name } as user metadata; a missing or taken username fails the sign-up.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, username, display_name)
  values (
    new.id,
    lower(trim(new.raw_user_meta_data ->> 'username')),
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), lower(trim(new.raw_user_meta_data ->> 'username')))
  );
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- Lets the sign-up form check a username before creating the account.
create function public.username_available(name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.profiles where username = lower(trim(name)))
$$;

-- ---------------------------------------------------------------------------------------------------------
-- Communities and membership
-- ---------------------------------------------------------------------------------------------------------

create table public.communities (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  name text not null check (char_length(trim(name)) between 3 and 50),
  description text not null default '' check (char_length(description) <= 240),
  -- 'group' for rider-created communities; brand/model/interest are starter communities added by the team.
  category text not null default 'group' check (category in ('brand', 'model', 'interest', 'group')),
  brand text,
  visibility text not null default 'public' check (visibility in ('public', 'private')),
  rules text[] not null default '{}' check (cardinality(rules) <= 10),
  hue int not null default floor(random() * 360)::int check (hue between 0 and 359),
  owner_id uuid default auth.uid() references public.profiles (id) on delete set null,
  member_count int not null default 0,
  created_at timestamptz not null default now()
);

create function public.slugify_community() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.slug is null then
    new.slug := trim(both '-' from left(regexp_replace(lower(new.name), '[^a-z0-9]+', '-', 'g'), 50))
      || '-' || substr(md5(gen_random_uuid()::text), 1, 4);
    new.slug := ltrim(new.slug, '-');
  end if;
  return new;
end $$;

create trigger communities_slug before insert on public.communities
for each row execute function public.slugify_community();

create table public.community_members (
  community_id uuid not null references public.communities (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  status text not null default 'active' check (status in ('active', 'pending')),
  created_at timestamptz not null default now(),
  primary key (community_id, user_id)
);
create index community_members_user_idx on public.community_members (user_id);

-- Role and status are decided here: the owner is always an active owner; joining a private group is a request.
create function public.set_member_role() returns trigger
language plpgsql security definer set search_path = '' as $$
declare c public.communities;
begin
  select * into c from public.communities where id = new.community_id;
  new.role := case when c.owner_id = new.user_id then 'owner' else 'member' end;
  new.status := case when new.role = 'owner' or c.visibility = 'public' then 'active' else 'pending' end;
  return new;
end $$;

create trigger community_members_role before insert on public.community_members
for each row execute function public.set_member_role();

create function public.add_owner_membership() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.owner_id is not null then
    insert into public.community_members (community_id, user_id) values (new.id, new.owner_id);
  end if;
  return new;
end $$;

create trigger communities_owner_member after insert on public.communities
for each row execute function public.add_owner_membership();

create function public.refresh_member_count() returns trigger
language plpgsql security definer set search_path = '' as $$
declare cid uuid := coalesce(new.community_id, old.community_id);
begin
  update public.communities
     set member_count = (select count(*) from public.community_members where community_id = cid and status = 'active')
   where id = cid;
  return null;
end $$;

create trigger community_members_count after insert or update or delete on public.community_members
for each row execute function public.refresh_member_count();

-- Used by policies; security definer so policies on community_members don't recurse into themselves.
create function public.is_member(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.community_members where community_id = cid and user_id = auth.uid() and status = 'active')
$$;

create function public.is_owner(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.communities where id = cid and owner_id = auth.uid())
$$;

-- Posts outside any community, and posts in public communities, are visible to every signed-in rider.
-- Posts in a private community are visible only to its active members.
create function public.can_read_community(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select cid is null
      or exists (select 1 from public.communities where id = cid and visibility = 'public')
      or public.is_member(cid)
$$;

-- ---------------------------------------------------------------------------------------------------------
-- Posts, comments, likes, reports, follows
-- ---------------------------------------------------------------------------------------------------------

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  community_id uuid references public.communities (id) on delete cascade,
  type text not null default 'text' check (type in ('text', 'route', 'ride', 'question', 'review', 'event')),
  content text not null check (char_length(trim(content)) between 1 and 500),
  route_id text check (char_length(route_id) <= 80),
  like_count int not null default 0,
  comment_count int not null default 0,
  created_at timestamptz not null default now()
);
create index posts_created_idx on public.posts (created_at desc);
create index posts_community_idx on public.posts (community_id, created_at desc);
create index posts_author_idx on public.posts (author_id, created_at desc);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  content text not null check (char_length(trim(content)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index comments_post_idx on public.comments (post_id, created_at);

create table public.post_likes (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index post_likes_user_idx on public.post_likes (user_id);

create table public.post_reports (
  post_id uuid not null references public.posts (id) on delete cascade,
  reporter_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  reason text not null default '' check (char_length(reason) <= 300),
  created_at timestamptz not null default now(),
  primary key (post_id, reporter_id)
);

create table public.follows (
  follower_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  followee_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index follows_followee_idx on public.follows (followee_id);

create function public.refresh_post_counts() returns trigger
language plpgsql security definer set search_path = '' as $$
declare pid uuid := coalesce(new.post_id, old.post_id);
begin
  if tg_table_name = 'post_likes' then
    update public.posts set like_count = (select count(*) from public.post_likes where post_id = pid) where id = pid;
  else
    update public.posts set comment_count = (select count(*) from public.comments where post_id = pid) where id = pid;
  end if;
  return null;
end $$;

create trigger post_likes_count after insert or delete on public.post_likes
for each row execute function public.refresh_post_counts();
create trigger comments_count after insert or delete on public.comments
for each row execute function public.refresh_post_counts();

-- ---------------------------------------------------------------------------------------------------------
-- Privileges: signed-in riders only, and only the columns they are allowed to write
-- ---------------------------------------------------------------------------------------------------------

revoke all on public.profiles, public.communities, public.community_members, public.posts, public.comments,
  public.post_likes, public.post_reports, public.follows from anon, authenticated;

grant select on public.profiles, public.communities, public.community_members, public.posts, public.comments,
  public.post_likes, public.follows to authenticated;

grant update (display_name, bio, location) on public.profiles to authenticated;
grant insert (name, description, visibility, rules) on public.communities to authenticated;
grant update (name, description, visibility, rules) on public.communities to authenticated;
grant delete on public.communities to authenticated;
grant insert (community_id) on public.community_members to authenticated;
grant update (status) on public.community_members to authenticated;
grant delete on public.community_members to authenticated;
grant insert (community_id, type, content, route_id) on public.posts to authenticated;
grant delete on public.posts to authenticated;
grant insert (post_id, content) on public.comments to authenticated;
grant delete on public.comments to authenticated;
grant insert (post_id) on public.post_likes to authenticated;
grant delete on public.post_likes to authenticated;
grant select, insert (post_id, reason) on public.post_reports to authenticated;
grant insert (followee_id) on public.follows to authenticated;
grant delete on public.follows to authenticated;

revoke execute on function public.handle_new_user, public.slugify_community, public.set_member_role,
  public.add_owner_membership, public.refresh_member_count, public.refresh_post_counts from public, anon, authenticated;
grant execute on function public.username_available to anon, authenticated;
grant execute on function public.is_member, public.is_owner, public.can_read_community to authenticated;

-- ---------------------------------------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.communities enable row level security;
alter table public.community_members enable row level security;
alter table public.posts enable row level security;
alter table public.comments enable row level security;
alter table public.post_likes enable row level security;
alter table public.post_reports enable row level security;
alter table public.follows enable row level security;

create policy "profiles are visible to riders" on public.profiles for select to authenticated using (true);
create policy "riders edit their own profile" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Community names and descriptions are visible to everyone so private groups can be shared and requested;
-- their posts and member lists are what stay private.
create policy "communities are visible to riders" on public.communities for select to authenticated using (true);
create policy "riders create communities they own" on public.communities for insert to authenticated
  with check (owner_id = auth.uid());
create policy "owners edit their community" on public.communities for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "owners delete their community" on public.communities for delete to authenticated
  using (owner_id = auth.uid());

create policy "members are visible in public communities and to fellow members" on public.community_members
  for select to authenticated
  using (user_id = auth.uid() or public.can_read_community(community_id) or public.is_owner(community_id));
create policy "riders join or request to join" on public.community_members for insert to authenticated
  with check (user_id = auth.uid());
create policy "owners approve requests" on public.community_members for update to authenticated
  using (public.is_owner(community_id)) with check (public.is_owner(community_id));
create policy "riders leave, owners remove members" on public.community_members for delete to authenticated
  using (role <> 'owner' and (user_id = auth.uid() or public.is_owner(community_id)));

create policy "posts are visible where the community is readable" on public.posts for select to authenticated
  using (public.can_read_community(community_id));
create policy "riders post as themselves where they are members" on public.posts for insert to authenticated
  with check (author_id = auth.uid() and (community_id is null or public.is_member(community_id)));
create policy "authors and community owners delete posts" on public.posts for delete to authenticated
  using (author_id = auth.uid() or (community_id is not null and public.is_owner(community_id)));

create policy "comments are visible with their post" on public.comments for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));
create policy "riders comment where they can post" on public.comments for insert to authenticated
  with check (
    author_id = auth.uid()
    and exists (select 1 from public.posts p where p.id = post_id and (p.community_id is null or public.is_member(p.community_id)))
  );
create policy "authors delete their comments" on public.comments for delete to authenticated
  using (author_id = auth.uid());

create policy "likes are visible with their post" on public.post_likes for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));
create policy "riders like posts they can see" on public.post_likes for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.posts p where p.id = post_id));
create policy "riders unlike" on public.post_likes for delete to authenticated using (user_id = auth.uid());

create policy "riders see their own reports" on public.post_reports for select to authenticated
  using (reporter_id = auth.uid());
create policy "riders report posts they can see" on public.post_reports for insert to authenticated
  with check (reporter_id = auth.uid() and exists (select 1 from public.posts p where p.id = post_id));

create policy "follows are visible to riders" on public.follows for select to authenticated using (true);
create policy "riders follow as themselves" on public.follows for insert to authenticated
  with check (follower_id = auth.uid());
create policy "riders unfollow" on public.follows for delete to authenticated using (follower_id = auth.uid());
