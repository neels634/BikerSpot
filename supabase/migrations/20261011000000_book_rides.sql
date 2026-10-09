-- Book Rides: organizers list multi-day tours with dated departures; riders book seats.
-- Run after 20261009000000_community.sql (uses public.profiles).
--
-- Bookings are written ONLY by the security-definer functions below (create_booking, cancel_booking, cancel_tour):
-- they lock the departure row, re-check every rule and compute the price from the tour itself, so a client can
-- neither overbook nor change what it pays. Payments are still a labelled mock (no money moves); a real gateway
-- would verify payment server-side before create_booking runs.

-- ---------------------------------------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------------------------------------

create table public.organizers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 3 and 60),
  description text not null default '' check (char_length(description) <= 600),
  years_experience int not null default 0 check (years_experience between 0 and 80),
  base text not null default '' check (char_length(base) <= 60),
  contact text not null default '' check (char_length(contact) <= 120),
  created_at timestamptz not null default now()
);

create table public.tours (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references public.organizers (id) on delete cascade,
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 3 and 100),
  destination text not null check (char_length(trim(destination)) between 2 and 80),
  start_from text not null check (char_length(trim(start_from)) between 2 and 60),
  stops jsonb not null default '[]' check (jsonb_typeof(stops) = 'array' and jsonb_array_length(stops) <= 30),
  categories text[] not null default '{}' check (categories <@ array['weekend', 'mountain', 'coastal', 'long', 'offroad', 'heritage', 'night', 'beginner']),
  km int not null check (km between 1 and 20000),
  days int not null check (days between 1 and 60),
  difficulty text not null check (difficulty in ('Easy', 'Moderate', 'Challenging')),
  base_price int not null check (base_price between 0 and 10000000), -- INR per rider
  solo_friendly boolean not null default true,
  group_bookings boolean not null default true,
  max_per_booking int not null default 4 check (max_per_booking between 1 and 6),
  min_experience text not null default 'new' check (min_experience in ('new', 'lt1', '1to3', '3to5', '5plus')),
  description text not null default '' check (char_length(description) <= 4000),
  experience_note text not null default '' check (char_length(experience_note) <= 600),
  bike_types text not null default '' check (char_length(bike_types) <= 200),
  roads text not null default '' check (char_length(roads) <= 200),
  season text not null default '' check (char_length(season) <= 200),
  inclusions text[] not null default '{}' check (cardinality(inclusions) <= 30),
  exclusions text[] not null default '{}' check (cardinality(exclusions) <= 30),
  gear text[] not null default '{}' check (cardinality(gear) <= 30),
  safety text[] not null default '{}' check (cardinality(safety) <= 30),
  itinerary jsonb not null default '[]' check (jsonb_typeof(itinerary) = 'array' and jsonb_array_length(itinerary) <= 60),
  -- [{id, name, description, price, unit: 'rider' | 'booking'}]
  addons jsonb not null default '[]' check (jsonb_typeof(addons) = 'array' and jsonb_array_length(addons) <= 10),
  -- {fullRefundDays, partialDays, partialPct}
  policy jsonb not null default '{"fullRefundDays": 7, "partialDays": 3, "partialPct": 50}' check (
    jsonb_typeof(policy) = 'object'
    and (policy ->> 'fullRefundDays')::int between 0 and 365
    and (policy ->> 'partialDays')::int between 0 and 365
    and (policy ->> 'partialPct')::int between 0 and 100
  ),
  -- Up to 4 images: BikerSpot library paths or small re-encoded JPEG data URLs (Supabase Storage is a follow-up).
  images text[] not null default '{}' check (cardinality(images) <= 4 and octet_length(array_to_string(images, '')) <= 1600000),
  status text not null default 'active' check (status in ('active', 'cancelled')),
  created_at timestamptz not null default now()
);
create index tours_owner_idx on public.tours (owner_id);

create table public.tour_departures (
  id uuid primary key default gen_random_uuid(),
  tour_id uuid not null references public.tours (id) on delete cascade,
  starts_on date not null,
  seats_total int not null check (seats_total between 1 and 60),
  -- Kept up to date by a trigger from confirmed bookings; capacity can never drop below it.
  seats_booked int not null default 0,
  constraint seats_not_below_booked check (seats_booked <= seats_total),
  unique (tour_id, starts_on)
);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique,
  user_id uuid not null references public.profiles (id) on delete cascade,
  tour_id uuid not null references public.tours (id) on delete cascade,
  departure_id uuid not null references public.tour_departures (id) on delete restrict,
  riders jsonb not null, -- participant details: visible only to the booker and the tour's organizer
  rider_count int not null check (rider_count between 1 and 6),
  addons jsonb not null default '{}',
  quote jsonb not null,
  status text not null default 'confirmed' check (status in ('confirmed', 'cancelled')),
  payment jsonb not null,
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 80),
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  cancel_reason text check (cancel_reason in ('rider', 'organizer')),
  refund jsonb,
  unique (user_id, idempotency_key)
);
create index bookings_user_idx on public.bookings (user_id, created_at desc);
create index bookings_departure_idx on public.bookings (departure_id) where status = 'confirmed';
create index bookings_tour_idx on public.bookings (tour_id);

-- ---------------------------------------------------------------------------------------------------------
-- Helpers and triggers
-- ---------------------------------------------------------------------------------------------------------

create function public.is_tour_owner(tid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tours where id = tid and owner_id = auth.uid())
$$;

create function public.has_booking_on(tid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.bookings where tour_id = tid and user_id = auth.uid())
$$;

create function public.experience_rank(e text) returns int
language sql immutable set search_path = '' as $$
  select case e when 'new' then 0 when 'lt1' then 1 when '1to3' then 2 when '3to5' then 3 when '5plus' then 4 else -1 end
$$;

create function public.refresh_seats_booked() returns trigger
language plpgsql security definer set search_path = '' as $$
declare dep uuid := coalesce(new.departure_id, old.departure_id);
begin
  -- Skip departures whose tour is being deleted in the same statement (e.g. an organizer's account is deleted).
  update public.tour_departures d
     set seats_booked = coalesce((select sum(rider_count) from public.bookings where departure_id = dep and status = 'confirmed'), 0)
   where d.id = dep and exists (select 1 from public.tours t where t.id = d.tour_id);
  return null;
end $$;
create trigger bookings_seats after insert or update or delete on public.bookings
for each row execute function public.refresh_seats_booked();

-- New departures must be in the future; organizers only add dates riders can still book.
create function public.check_departure_date() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.starts_on < current_date + 1 then
    raise exception 'Departure dates must be in the future.' using errcode = 'P0001', hint = 'bad-date';
  end if;
  return new;
end $$;
create trigger tour_departures_date before insert on public.tour_departures
for each row execute function public.check_departure_date();

-- A tour may only be filed under the organizer profile its owner owns.
create function public.check_tour_organizer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.organizers where id = new.organizer_id and owner_id = new.owner_id) then
    raise exception 'Create your organizer profile first.' using errcode = 'P0001', hint = 'forbidden';
  end if;
  return new;
end $$;
create trigger tours_organizer before insert or update on public.tours
for each row execute function public.check_tour_organizer();

-- ---------------------------------------------------------------------------------------------------------
-- Booking functions (the only way bookings are written)
-- ---------------------------------------------------------------------------------------------------------

create function public.fail(msg text, code text) returns void
language plpgsql set search_path = '' as $$
begin
  raise exception '%', msg using errcode = 'P0001', hint = code;
end $$;

create function public.create_booking(p_departure uuid, p_riders jsonb, p_addons jsonb, p_idempotency_key text, p_payment_ref text)
returns public.bookings
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  existing public.bookings;
  dep public.tour_departures;
  t public.tours;
  n int;
  r jsonb;
  i int;
  phone text;
  ephone text;
  a record;
  qty int;
  capped int;
  lines jsonb := '[]';
  addons_total int := 0;
  base int;
  subtotal int;
  fee int;
  gst int;
  v_ref text;
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  result public.bookings;
begin
  if uid is null then perform public.fail('Please sign in to book.', 'unauthenticated'); end if;

  -- Same idempotency key from the same rider: return the booking already made (double-click, retry).
  select * into existing from public.bookings where user_id = uid and idempotency_key = p_idempotency_key;
  if found then return existing; end if;

  -- Lock the departure so concurrent bookings for it run one at a time.
  select * into dep from public.tour_departures where id = p_departure for update;
  if not found then perform public.fail('That departure date does not exist.', 'departure-missing'); end if;
  select * into t from public.tours where id = dep.tour_id;
  if t.status <> 'active' then perform public.fail('This ride is no longer available.', 'ride-unavailable'); end if;
  if dep.starts_on < current_date + 1 then perform public.fail('Bookings for this departure are closed.', 'departure-closed'); end if;

  if jsonb_typeof(p_riders) is distinct from 'array' then perform public.fail('Add at least one rider.', 'rider-count'); end if;
  n := jsonb_array_length(p_riders);
  if n < 1 or n > least(t.max_per_booking, 6) then
    perform public.fail(format('You can book 1–%s riders at a time.', least(t.max_per_booking, 6)), 'rider-count');
  end if;

  for i in 0 .. n - 1 loop
    r := p_riders -> i;
    phone := regexp_replace(coalesce(r ->> 'phone', ''), '\s', '', 'g');
    ephone := regexp_replace(coalesce(r ->> 'emergencyPhone', ''), '\s', '', 'g');
    if char_length(trim(coalesce(r ->> 'fullName', ''))) < 2
       or (case when jsonb_typeof(r -> 'age') = 'number' then (r ->> 'age')::numeric not between 18 and 75 else true end)
       or phone !~ '^(\+91-?)?[6-9][0-9]{9}$'
       or ephone !~ '^(\+91-?)?[6-9][0-9]{9}$' or right(ephone, 10) = right(phone, 10)
       or char_length(trim(coalesce(r ->> 'emergencyName', ''))) < 2
       or char_length(trim(coalesce(r ->> 'bike', ''))) < 2
       or (i = 0 and coalesce(r ->> 'email', '') !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$') then
      perform public.fail(format('Rider %s: check the details and try again.', i + 1), 'rider-invalid');
    end if;
    if public.experience_rank(r ->> 'experience') < public.experience_rank(t.min_experience) then
      perform public.fail(format('Rider %s: this ride needs more riding experience.', i + 1), 'rider-invalid');
    end if;
  end loop;

  if exists (select 1 from public.bookings where user_id = uid and departure_id = dep.id and status = 'confirmed') then
    perform public.fail('You already have a booking for this departure. Open My Bookings to manage it.', 'duplicate');
  end if;
  if dep.seats_booked + n > dep.seats_total then
    perform public.fail(case when dep.seats_total - dep.seats_booked <= 0 then 'Sorry, this departure just sold out.'
      else format('Only %s seat%s left on this departure.', dep.seats_total - dep.seats_booked, case when dep.seats_total - dep.seats_booked = 1 then '' else 's' end) end, 'sold-out');
  end if;

  -- Price comes from the tour, never from the client. Mirrors quote() in src/booking/service.ts.
  base := t.base_price * n;
  for a in select * from jsonb_to_recordset(t.addons) as x(id text, name text, price int, unit text) loop
    qty := case when jsonb_typeof(coalesce(p_addons, '{}') -> a.id) = 'number' then greatest(0, floor((p_addons ->> a.id)::numeric))::int else 0 end;
    capped := case when a.unit = 'rider' then least(qty, n) else least(qty, 1) end;
    if capped > 0 then
      lines := lines || jsonb_build_object('label', a.name || case when capped > 1 then ' × ' || capped else '' end, 'amount', a.price * capped);
      addons_total := addons_total + a.price * capped;
    end if;
  end loop;
  subtotal := base + addons_total;
  fee := round(subtotal * 2.5 / 100);
  gst := round((subtotal + fee) * 5 / 100);

  loop
    v_ref := 'BS-';
    for i in 1 .. 6 loop v_ref := v_ref || substr(alphabet, floor(random() * 32)::int + 1, 1); end loop;
    exit when not exists (select 1 from public.bookings where ref = v_ref);
  end loop;

  insert into public.bookings (ref, user_id, tour_id, departure_id, riders, rider_count, addons, quote, payment, idempotency_key)
  values (
    v_ref, uid, t.id, dep.id, p_riders, n, coalesce(p_addons, '{}'),
    jsonb_build_object('riders', n, 'perRider', t.base_price, 'base', base, 'addonLines', lines, 'addons', addons_total,
      'subtotal', subtotal, 'platformFee', fee, 'gst', gst, 'total', subtotal + fee + gst),
    jsonb_build_object('mode', 'mock', 'status', 'mock-paid', 'transactionId', left(coalesce(p_payment_ref, ''), 60)),
    p_idempotency_key
  )
  returning * into result;
  return result;
end $$;

create function public.cancel_booking(p_ref text) returns public.bookings
language plpgsql security definer set search_path = '' as $$
declare
  b public.bookings;
  dep public.tour_departures;
  t public.tours;
  days_left int;
  pct int;
  amount int;
  result public.bookings;
begin
  select * into b from public.bookings where ref = p_ref and user_id = auth.uid() for update;
  -- Not found and not-yours look the same, so references can't be probed.
  if not found then perform public.fail('Booking not found.', 'not-found'); end if;
  if b.status = 'cancelled' then perform public.fail('This booking is already cancelled.', 'not-cancellable'); end if;
  select * into dep from public.tour_departures where id = b.departure_id;
  select * into t from public.tours where id = b.tour_id;
  days_left := dep.starts_on - current_date;
  if days_left < 0 then perform public.fail('This ride has already departed.', 'not-cancellable'); end if;
  pct := case
    when days_left >= (t.policy ->> 'fullRefundDays')::int then 100
    when days_left >= (t.policy ->> 'partialDays')::int then (t.policy ->> 'partialPct')::int
    else 0 end;
  amount := round((b.quote ->> 'total')::int * pct / 100.0);
  update public.bookings set
    status = 'cancelled', cancelled_at = now(), cancel_reason = 'rider',
    refund = jsonb_build_object('pct', pct, 'amount', amount),
    payment = payment || jsonb_build_object('status', case when pct = 100 then 'mock-refunded' when pct = 0 then payment ->> 'status' else 'mock-partially-refunded' end)
  where id = b.id
  returning * into result;
  return result;
end $$;

-- Organizer cancels a whole tour: every confirmed booking is cancelled with a full (mock) refund.
create function public.cancel_tour(p_tour uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not public.is_tour_owner(p_tour) then perform public.fail('You can only cancel your own rides.', 'forbidden'); end if;
  update public.tours set status = 'cancelled' where id = p_tour;
  update public.bookings set
    status = 'cancelled', cancelled_at = now(), cancel_reason = 'organizer',
    refund = jsonb_build_object('pct', 100, 'amount', (quote ->> 'total')::int),
    payment = payment || '{"status": "mock-refunded"}'
  where tour_id = p_tour and status = 'confirmed';
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------------------------------------------------------------------------------------------------------
-- Privileges and row level security
-- ---------------------------------------------------------------------------------------------------------

revoke all on public.organizers, public.tours, public.tour_departures, public.bookings from anon, authenticated;
grant select on public.organizers, public.tours, public.tour_departures, public.bookings to authenticated;
grant insert (name, description, years_experience, base, contact) on public.organizers to authenticated;
grant update (name, description, years_experience, base, contact) on public.organizers to authenticated;
grant insert (organizer_id, title, destination, start_from, stops, categories, km, days, difficulty, base_price, solo_friendly,
  group_bookings, max_per_booking, min_experience, description, experience_note, bike_types, roads, season, inclusions,
  exclusions, gear, safety, itinerary, addons, policy, images) on public.tours to authenticated;
grant update (title, destination, start_from, stops, categories, km, days, difficulty, base_price, solo_friendly,
  group_bookings, max_per_booking, min_experience, description, experience_note, bike_types, roads, season, inclusions,
  exclusions, gear, safety, itinerary, addons, policy, images) on public.tours to authenticated;
grant insert (tour_id, starts_on, seats_total) on public.tour_departures to authenticated;
grant update (seats_total) on public.tour_departures to authenticated;
grant delete on public.tour_departures to authenticated;
-- bookings: no insert/update/delete for clients at all; only the functions above write them.

revoke execute on function public.refresh_seats_booked, public.check_departure_date, public.check_tour_organizer, public.fail
  from public, anon, authenticated;
revoke execute on function public.create_booking, public.cancel_booking, public.cancel_tour from public, anon;
grant execute on function public.create_booking, public.cancel_booking, public.cancel_tour to authenticated;
grant execute on function public.is_tour_owner, public.has_booking_on, public.experience_rank to authenticated;

alter table public.organizers enable row level security;
alter table public.tours enable row level security;
alter table public.tour_departures enable row level security;
alter table public.bookings enable row level security;

create policy "organizers are visible to riders" on public.organizers for select to authenticated using (true);
create policy "riders create their own organizer profile" on public.organizers for insert to authenticated with check (owner_id = auth.uid());
create policy "organizers edit their own profile" on public.organizers for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Active tours are public to riders; cancelled ones stay visible to their organizer and to riders who booked them.
create policy "riders see active tours" on public.tours for select to authenticated
  using (status = 'active' or owner_id = auth.uid() or public.has_booking_on(id));
create policy "organizers create tours" on public.tours for insert to authenticated with check (owner_id = auth.uid());
create policy "organizers edit their tours" on public.tours for update to authenticated
  using (owner_id = auth.uid() and status = 'active') with check (owner_id = auth.uid());

create policy "departures are visible with their tour" on public.tour_departures for select to authenticated
  using (exists (select 1 from public.tours t where t.id = tour_id));
create policy "organizers add departures" on public.tour_departures for insert to authenticated with check (public.is_tour_owner(tour_id));
create policy "organizers change capacity" on public.tour_departures for update to authenticated
  using (public.is_tour_owner(tour_id)) with check (public.is_tour_owner(tour_id));
create policy "organizers remove departures" on public.tour_departures for delete to authenticated using (public.is_tour_owner(tour_id));

create policy "riders see their bookings, organizers see bookings on their tours" on public.bookings for select to authenticated
  using (user_id = auth.uid() or public.is_tour_owner(tour_id));
