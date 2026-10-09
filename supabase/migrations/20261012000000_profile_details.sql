-- Richer rider profiles: photo, about, riding since/style, interests and current bike, plus an `onboarded` flag
-- so new riders are taken to "Create your profile" once after signing up.
-- Run after 20261009000000_community.sql.

alter table public.profiles
  -- Small square JPEG data URL made in the browser (192 px). Supabase Storage is a later upgrade.
  add column avatar_url text check (avatar_url is null or (avatar_url like 'data:image/jpeg;base64,%' and octet_length(avatar_url) <= 60000)),
  add column about text not null default '' check (char_length(about) <= 600),
  add column riding_since int check (riding_since between 1950 and 2100),
  add column riding_style text not null default '' check (char_length(riding_style) <= 40),
  add column interests text[] not null default '{}' check (cardinality(interests) <= 8 and char_length(array_to_string(interests, '')) <= 240),
  add column bike text not null default '' check (char_length(bike) <= 80),
  add column onboarded boolean not null default false;

-- Riders already using the app before this change keep going straight in; they can fill these in from Edit profile.
update public.profiles set onboarded = true;

grant update (avatar_url, about, riding_since, riding_style, interests, bike, onboarded) on public.profiles to authenticated;
