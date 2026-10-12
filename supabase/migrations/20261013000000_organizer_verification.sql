-- Organizer verification (option A): anyone can list tours; organizers that BikerSpot has checked get a
-- "Verified organizer" badge. Organizers ask for a check from the app; an admin approves it in the Supabase
-- dashboard (SQL Editor or Table Editor), never the app:
--   update public.organizers set verified_at = now() where id = '<organizer id>';
-- Run after 20261011000000_book_rides.sql.

alter table public.organizers
  add column verification_requested_at timestamptz,
  add column verified_at timestamptz;

-- No client grant covers these columns. Requests go through this function, so the timestamp is the server's.
create function public.request_organizer_verification() returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare t timestamptz;
begin
  update public.organizers set verification_requested_at = coalesce(verification_requested_at, now())
   where owner_id = auth.uid() and verified_at is null
  returning verification_requested_at into t;
  if t is null then
    raise exception 'No unverified organizer profile for this account.' using errcode = 'P0001', hint = 'no-organizer';
  end if;
  return t;
end $$;
revoke all on function public.request_organizer_verification() from public, anon;
grant execute on function public.request_organizer_verification() to authenticated;

-- The badge vouches for the details that were checked. Renaming the organizer or changing its contact
-- details removes it (and the pending request), so a new check is needed.
create function public.reset_organizer_verification() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.name is distinct from old.name or new.contact is distinct from old.contact) and new.verified_at is not distinct from old.verified_at then
    new.verified_at := null;
    new.verification_requested_at := null;
  end if;
  return new;
end $$;
create trigger organizers_reset_verification before update on public.organizers
for each row execute function public.reset_organizer_verification();
