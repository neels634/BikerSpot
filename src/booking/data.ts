// SAMPLE DATA for the Book Rides prototype. Operators, prices, dates, seat counts and ratings are invented.
// Nothing here is a real operator, a real booking, or a verified review.
import { destPhoto, slotPhoto } from '../data/photos.ts'
import { addDays, toISODate } from './service.ts'
import type { Addon, CancelPolicy, CategoryId, DayPlan, Departure, Organizer, Ride, Stop } from './types.ts'

const imgs = (...xs: (string | undefined)[]) => xs.filter((x): x is string => !!x)
const SNOW = slotPhoto('login')
const RIDER = slotPhoto('hero-sunset')
const GREEN = slotPhoto('hero-explore')
const MOTO = slotPhoto('hero-bikes')
const D = destPhoto

export const CATEGORIES: { id: CategoryId; label: string; blurb: string; image?: string; hue: number }[] = [
  { id: 'weekend', label: 'Weekend Getaways', blurb: '1–3 days, close to home', image: D('mahabaleshwar'), hue: 28 },
  { id: 'mountain', label: 'Mountain Adventures', blurb: 'Passes, ghats and high roads', image: SNOW, hue: 215 },
  { id: 'coastal', label: 'Coastal Rides', blurb: 'Sea breeze and beach roads', image: D('harihareshwar'), hue: 195 },
  { id: 'long', label: 'Long-Distance Tours', blurb: 'Multi-day expeditions', image: RIDER, hue: 24 },
  { id: 'offroad', label: 'Off-Road Adventures', blurb: 'Trails, dirt and mud', image: D('harishchandragad'), hue: 95 },
  { id: 'heritage', label: 'Heritage Rides', blurb: 'Forts, caves and old towns', image: D('raigad'), hue: 35 },
  { id: 'night', label: 'Night Rides', blurb: 'Quiet roads after dark', image: MOTO, hue: 250 },
  { id: 'beginner', label: 'Beginner-Friendly', blurb: 'Easy pace, supported group', image: D('bhandardara'), hue: 150 },
]
export const categoryLabel = (id: CategoryId) => CATEGORIES.find((c) => c.id === id)?.label ?? id

export const SAMPLE_ORGANIZERS: Organizer[] = [
  { id: 'org-sahyadri', name: 'Sahyadri Trails', description: 'Weekend and coastal tours out of Pune with a sweep rider and a support van on every departure.', yearsExperience: 7, ridesHosted: 140, base: 'Pune', sample: true },
  { id: 'org-highline', name: 'Highline Moto Tours', description: 'Himalayan expeditions with mechanics, oxygen kits and altitude-acclimatisation days built in.', yearsExperience: 11, ridesHosted: 85, base: 'Manali', sample: true },
  { id: 'org-konkan', name: 'Konkan Roadies', description: 'A riding club that organises relaxed coastal and heritage rides for mixed-experience groups.', yearsExperience: 4, ridesHosted: 62, base: 'Mumbai', sample: true },
  { id: 'org-ghat', name: 'Ghat Riders Collective', description: 'Trail and off-road specialists running small-batch rides on the Sahyadri plateau.', yearsExperience: 5, ridesHosted: 48, base: 'Pune', sample: true },
  { id: 'org-nightowl', name: 'Night Owl Moto Club', description: 'Short, safety-first night rides with reflective-gear checks and a fixed pace.', yearsExperience: 3, ridesHosted: 90, base: 'Pune', sample: true },
]

const policy = (full = 7, partial = 3, pct = 50): CancelPolicy => ({ fullRefundDays: full, partialDays: partial, partialPct: pct })
const stops = (...n: (string | [string, string])[]): Stop[] => n.map((x) => (Array.isArray(x) ? { name: x[0], destId: x[1] } : { name: x }))

const GEAR = ['ISI/DOT-certified full-face helmet', 'Riding jacket with armour', 'Riding gloves', 'Closed riding shoes or boots', 'Rain liner (monsoon departures)']
const SAFETY = [
  'A briefing is held before every departure; attendance is mandatory.',
  'Riders follow the lead and sweep riders and keep their assigned position.',
  'No riding under the influence of alcohol or other substances.',
  'Organizers may stop any rider they consider unfit to continue.',
]
const addon = (id: string, name: string, description: string, price: number, unit: Addon['unit'] = 'rider'): Addon => ({ id, name, description, price, unit })

/** Departure offsets are days from today so the sample list always looks current. Negative = already departed. */
function deps(rideId: string, offsets: number[], seats: number, reserved: number[]): Departure[] {
  const today = toISODate(Date.now())
  return offsets.map((o, i) => ({ id: `${rideId}-d${i + 1}`, date: addDays(today, o), seatsTotal: seats, reserved: reserved[i] ?? 0 }))
}

function plan(rows: [string, string, string, number, string, string[], string?, string?][]): DayPlan[] {
  return rows.map(([title, from, to, km, departure, stp, fuel, overnight], i) => ({ day: i + 1, title, from, to, km, departure, stops: stp, fuel, overnight }))
}

type Base = Omit<Ride, 'sample' | 'status' | 'policy' | 'gear' | 'safety' | 'addons' | 'maxPerBooking'> & Partial<Pick<Ride, 'policy' | 'addons' | 'maxPerBooking'>>
const ride = (r: Base): Ride => ({
  policy: policy(), addons: [], maxPerBooking: 4, ...r, gear: GEAR, safety: SAFETY, sample: true, status: 'active',
})

export const SAMPLE_RIDES: Ride[] = [
  ride({
    id: 'pune-goa-coastal', title: 'Pune to Goa Coastal Adventure', destination: 'Goa', from: 'Pune',
    stops: stops(['Pune', 'pune'], 'Kolhapur', ['Amboli Ghat', 'amboli'], ['Tarkarli', 'tarkarli'], 'Goa'), categories: ['coastal', 'long'], km: 910, days: 4, difficulty: 'Moderate', basePrice: 18500,
    organizerId: 'org-sahyadri', soloFriendly: true, groupBookings: true, minExperience: 'lt1',
    description: 'Cross the Western Ghats via Amboli, roll down to the Sindhudurg coast and finish with a beach day in Goa. A support van carries luggage so you can ride light.',
    experienceNote: 'Comfortable with 250+ km days and ghat descents.', bikeTypes: 'Any 150 cc+ touring or adventure motorcycle', roads: 'Mostly tarmac. Ghat sections can be wet and have loose gravel on shoulders.', season: 'November – February is best; avoid peak monsoon.',
    inclusions: ['3 nights’ accommodation (twin sharing)', 'Daily breakfast and 2 dinners', 'Ride leader, sweep rider and support van', 'Basic first-aid and mechanical support'], exclusions: ['Fuel', 'Lunches', 'Motorcycle (BYO or add-on)', 'Personal expenses and travel insurance'],
    itinerary: plan([
      ['Pune to Kolhapur', 'Pune', 'Kolhapur', 235, '06:00', ['Satara chai stop', 'Panhala viewpoint (optional)'], 'Fuel at Karad', 'Kolhapur hotel'],
      ['Kolhapur to Tarkarli', 'Kolhapur', 'Tarkarli', 180, '07:30', ['Amboli Ghat viewpoint', 'Sawantwadi lunch stop'], 'Fuel at Sawantwadi', 'Beach resort, Tarkarli'],
      ['Tarkarli to Goa', 'Tarkarli', 'Goa', 140, '08:30', ['Sindhudurg fort ferry (optional)', 'Border crossing'], 'Fuel before the border', 'Beach stay, North Goa'],
      ['Goa to Pune (ride or van)', 'Goa', 'Pune', 355, '06:30', ['Belgaum breakfast'], 'Fuel at Belgaum', undefined],
    ]),
    addons: [addon('bike', 'Motorcycle hire (Himalayan 450 class)', 'Per rider, 4 days, fuel not included', 7200), addon('tee', 'Tour T-shirt', 'One per rider', 600), addon('single', 'Single-room upgrade', 'Per booking, all nights', 4500, 'booking')],
    images: imgs(D('tarkarli'), D('ganpatipule'), D('harihareshwar')), departures: deps('pune-goa-coastal', [12, 33, 61, -24], 12, [4, 7, 1, 8]), rating: { avg: 4.6, count: 38 },
  }),
  ride({
    id: 'manali-leh', title: 'Manali to Leh Himalayan Expedition', destination: 'Leh, Ladakh', from: 'Manali',
    stops: stops('Manali', 'Jispa', 'Sarchu', 'Pang', 'Leh'), categories: ['mountain', 'long', 'offroad'], km: 480, days: 8, difficulty: 'Challenging', basePrice: 58000,
    organizerId: 'org-highline', soloFriendly: true, groupBookings: true, minExperience: '3to5', maxPerBooking: 3,
    description: 'Cross Rohtang, Baralacha La, Nakee La and Tanglang La over eight days with built-in acclimatisation. Mechanics, oxygen and a sweep vehicle travel with the group.',
    experienceNote: 'Experience on loose surfaces and at altitude is strongly recommended.', bikeTypes: 'Adventure motorcycle, 250 cc or larger', roads: 'Mixed tarmac, broken surface, water crossings and loose gravel above 4,500 m.', season: 'June – September only.',
    inclusions: ['7 nights’ accommodation incl. camps', 'All breakfasts and dinners', 'Permits and entry fees', 'Mechanic, oxygen cylinders and backup vehicle', 'Ride leader and sweep rider'], exclusions: ['Fuel', 'Lunches', 'Motorcycle hire (add-on)', 'Travel and medical insurance (mandatory)'],
    itinerary: plan([
      ['Arrive in Manali', 'Manali', 'Manali', 0, '—', ['Briefing and bike check'], undefined, 'Manali hotel'],
      ['Manali to Jispa', 'Manali', 'Jispa', 140, '07:00', ['Rohtang Pass', 'Keylong lunch'], 'Fuel at Tandi — last pump for 350 km', 'Jispa camp'],
      ['Jispa to Sarchu', 'Jispa', 'Sarchu', 85, '08:00', ['Zing Zing Bar', 'Baralacha La'], undefined, 'Sarchu tents'],
      ['Sarchu to Pang', 'Sarchu', 'Pang', 80, '08:00', ['Gata Loops', 'Nakee La'], undefined, 'Pang camp'],
      ['Pang to Leh', 'Pang', 'Leh', 190, '07:00', ['More Plains', 'Tanglang La'], 'Fuel at Upshi', 'Leh hotel'],
      ['Rest and acclimatisation', 'Leh', 'Leh', 0, '—', ['Local sightseeing on foot'], undefined, 'Leh hotel'],
      ['Leh local ride', 'Leh', 'Leh', 90, '09:00', ['Magnetic Hill', 'Sangam'], undefined, 'Leh hotel'],
      ['Departure', 'Leh', 'Leh', 0, '—', ['Farewell breakfast'], undefined, undefined],
    ]),
    addons: [addon('bike', 'Royal Enfield Himalayan hire', 'Per rider, 8 days, fuel not included', 24000), addon('oxygen', 'Personal oxygen can', 'Per rider', 900)],
    policy: policy(30, 14, 50), images: imgs(SNOW, RIDER), departures: deps('manali-leh', [48, 75, -40], 10, [3, 0, 7]), rating: { avg: 4.8, count: 21 },
  }),
  ride({
    id: 'mumbai-mahabaleshwar', title: 'Mumbai to Mahabaleshwar Weekend Ride', destination: 'Mahabaleshwar', from: 'Mumbai',
    stops: stops(['Mumbai', 'mumbai'], ['Lonavala', 'lonavala'], ['Panchgani', 'panchgani'], ['Mahabaleshwar', 'mahabaleshwar']), categories: ['weekend', 'mountain', 'beginner'], km: 265, days: 2, difficulty: 'Easy', basePrice: 6800,
    organizerId: 'org-konkan', soloFriendly: true, groupBookings: true, minExperience: 'new', maxPerBooking: 6,
    description: 'A relaxed two-day ride up the Sahyadri to Panchgani and Mahabaleshwar, with strawberry stops and sunset at Arthur’s Seat. Suitable for newer riders.',
    experienceNote: 'No ghat experience needed; the group rides at a fixed, relaxed pace.', bikeTypes: 'Any 125 cc+ motorcycle', roads: 'Well-maintained highway and state road with some ghat sections.', season: 'October – May.',
    inclusions: ['1 night’s accommodation', 'Dinner and breakfast', 'Ride leader and sweep rider'], exclusions: ['Fuel', 'Lunch', 'Entry fees', 'Motorcycle hire'],
    itinerary: plan([
      ['Mumbai to Mahabaleshwar', 'Mumbai', 'Mahabaleshwar', 265, '06:30', ['Lonavala breakfast', 'Panchgani table land'], 'Fuel at Khopoli', 'Mahabaleshwar resort'],
      ['Mahabaleshwar to Mumbai', 'Mahabaleshwar', 'Mumbai', 265, '09:00', ['Arthur’s Seat', 'Strawberry farm'], 'Fuel at Wai', undefined],
    ]),
    addons: [addon('bike', 'Motorcycle hire (125–200 cc)', 'Per rider, 2 days', 2200), addon('tee', 'Tour T-shirt', 'One per rider', 600)],
    policy: policy(5, 2, 50), images: imgs(D('mahabaleshwar'), D('lonavala'), GREEN), departures: deps('mumbai-mahabaleshwar', [9, 16, 23, 30], 14, [9, 5, 2, 0]), rating: { avg: 4.4, count: 56 },
  }),
  ride({
    id: 'pune-konkan-escape', title: 'Pune to Konkan Coastal Escape', destination: 'Konkan coast', from: 'Pune',
    stops: stops(['Pune', 'pune'], ['Raigad', 'raigad'], ['Harihareshwar', 'harihareshwar'], ['Ganpatipule', 'ganpatipule']), categories: ['coastal', 'weekend'], km: 620, days: 3, difficulty: 'Moderate', basePrice: 11900,
    organizerId: 'org-sahyadri', soloFriendly: true, groupBookings: true, minExperience: 'lt1',
    description: 'Drop down the Varandha ghat, follow the coast road to Harihareshwar, then on to Ganpatipule for a beach evening before the ride home.',
    experienceNote: 'Comfortable with ghat riding and 200 km days.', bikeTypes: 'Any 150 cc+ motorcycle', roads: 'Tarmac with steep ghat descents and a few rough coastal patches.', season: 'October – March.',
    inclusions: ['2 nights’ beach stay', 'Breakfasts and one dinner', 'Ride leader, sweep rider and van'], exclusions: ['Fuel', 'Lunches', 'Motorcycle hire', 'Ferry tickets'],
    itinerary: plan([
      ['Pune to Harihareshwar', 'Pune', 'Harihareshwar', 175, '06:30', ['Varandha ghat', 'Mahad breakfast'], 'Fuel at Mahad', 'Harihareshwar beach stay'],
      ['Harihareshwar to Ganpatipule', 'Harihareshwar', 'Ganpatipule', 210, '08:00', ['Velas ferry', 'Dapoli lunch'], 'Fuel at Dapoli', 'Ganpatipule resort'],
      ['Ganpatipule to Pune', 'Ganpatipule', 'Pune', 335, '06:30', ['Amba ghat'], 'Fuel at Sangameshwar', undefined],
    ]),
    addons: [addon('tee', 'Tour T-shirt', 'One per rider', 600), addon('single', 'Single-room upgrade', 'Per booking, all nights', 3000, 'booking')],
    images: imgs(D('ganpatipule'), D('harihareshwar'), D('tarkarli')), departures: deps('pune-konkan-escape', [7, 21, 42], 12, [10, 3, 0]), rating: { avg: 4.5, count: 29 },
  }),
  ride({
    id: 'spiti-expedition', title: 'Spiti Valley Motorcycle Expedition', destination: 'Spiti Valley', from: 'Chandigarh',
    stops: stops('Chandigarh', 'Shimla', 'Kalpa', 'Kaza', 'Chandratal', 'Manali'), categories: ['mountain', 'long', 'offroad'], km: 1150, days: 10, difficulty: 'Challenging', basePrice: 72000,
    organizerId: 'org-highline', soloFriendly: true, groupBookings: false, minExperience: '3to5', maxPerBooking: 2,
    description: 'A ten-day circuit through Kinnaur and Spiti to Chandratal Lake, including stretches of rough trail and several water crossings.',
    experienceNote: 'Demanding. Prior high-altitude riding is expected.', bikeTypes: 'Adventure motorcycle with good ground clearance', roads: 'Narrow mountain roads, landslide zones and unpaved stretches.', season: 'June – September.',
    inclusions: ['9 nights’ stay (hotels and homestays)', 'Breakfast and dinner', 'Permits', 'Mechanic and backup vehicle', 'Oxygen and first-aid'], exclusions: ['Fuel', 'Lunches', 'Motorcycle hire', 'Insurance (mandatory)'],
    itinerary: plan([
      ['Chandigarh to Shimla', 'Chandigarh', 'Shimla', 115, '08:00', ['Kalka'], undefined, 'Shimla'],
      ['Shimla to Kalpa', 'Shimla', 'Kalpa', 235, '07:00', ['Narkanda', 'Sangla valley'], 'Fuel at Rampur', 'Kalpa'],
      ['Kalpa to Kaza', 'Kalpa', 'Kaza', 190, '07:30', ['Nako lake', 'Tabo monastery'], 'Fuel at Reckong Peo', 'Kaza'],
      ['Kaza local day', 'Kaza', 'Kaza', 120, '09:00', ['Key monastery', 'Kibber', 'Langza'], undefined, 'Kaza'],
      ['Kaza to Chandratal', 'Kaza', 'Chandratal', 100, '08:00', ['Kunzum Pass'], undefined, 'Chandratal camp'],
      ['Chandratal to Manali', 'Chandratal', 'Manali', 120, '08:00', ['Batal', 'Atal Tunnel'], undefined, 'Manali'],
    ]),
    addons: [addon('bike', 'Adventure motorcycle hire', 'Per rider, 10 days, fuel not included', 30000), addon('oxygen', 'Personal oxygen can', 'Per rider', 900)],
    policy: policy(30, 14, 50), images: imgs(SNOW, RIDER), departures: deps('spiti-expedition', [58, 90], 8, [2, 0]), rating: null,
  }),
  ride({
    id: 'sahyadri-fort-trail', title: 'Sahyadri Fort Trail — Raigad & Sinhagad', destination: 'Raigad Fort', from: 'Pune',
    stops: stops(['Pune', 'pune'], ['Sinhagad', 'sinhagad'], ['Tamhini Ghat', 'tamhini'], ['Raigad', 'raigad']), categories: ['heritage', 'weekend'], km: 310, days: 2, difficulty: 'Moderate', basePrice: 5900,
    organizerId: 'org-ghat', soloFriendly: true, groupBookings: true, minExperience: 'lt1', maxPerBooking: 4,
    description: 'Ride two of the Sahyadri’s most storied forts in a weekend. A local historian joins the group at Raigad to walk the ramparts.',
    experienceNote: 'Moderate ghat roads; the fort climb is optional (ropeway available at Raigad).', bikeTypes: 'Any 150 cc+ motorcycle', roads: 'Ghat roads; can be slippery in the monsoon.', season: 'September – February.',
    inclusions: ['1 night’s homestay', 'Dinner and breakfast', 'Historian-led fort walk', 'Ride leader and sweep rider'], exclusions: ['Fuel', 'Lunch', 'Fort entry and ropeway tickets'],
    itinerary: plan([
      ['Pune to Raigad via Sinhagad', 'Pune', 'Raigad', 165, '06:00', ['Sinhagad sunrise', 'Tamhini Ghat'], 'Fuel at Paud', 'Homestay near Mahad'],
      ['Raigad fort and return', 'Raigad', 'Pune', 145, '07:30', ['Fort walk or ropeway'], 'Fuel at Mahad', undefined],
    ]),
    addons: [addon('ropeway', 'Raigad ropeway tickets', 'Per rider', 450)],
    images: imgs(D('raigad'), D('sinhagad'), D('panhala')), departures: deps('sahyadri-fort-trail', [11, 25, 39], 10, [6, 2, 0]), rating: { avg: 4.3, count: 17 },
  }),
  ride({
    id: 'harishchandragad-offroad', title: 'Harishchandragad Off-Road Weekend', destination: 'Harishchandragad', from: 'Pune',
    stops: stops(['Pune', 'pune'], ['Malshej Ghat', 'malshej'], ['Harishchandragad', 'harishchandragad']), categories: ['offroad', 'mountain'], km: 330, days: 2, difficulty: 'Challenging', basePrice: 7500,
    organizerId: 'org-ghat', soloFriendly: true, groupBookings: false, minExperience: '1to3', maxPerBooking: 3,
    description: 'Trail riding through Malshej and the Pachnai approach, with an optional trek to Konkan Kada at dawn. Small group, trail skills coaching included.',
    experienceNote: 'You should be comfortable on loose gravel and steep, rutted climbs.', bikeTypes: 'Dual-sport or adventure motorcycle', roads: 'Rough trail and rocky track for the last 12 km.', season: 'September – January.',
    inclusions: ['Homestay in Pachnai', 'Dinner, breakfast', 'Trail briefing', 'Recovery support'], exclusions: ['Fuel', 'Lunch', 'Motorcycle hire'],
    itinerary: plan([
      ['Pune to Pachnai', 'Pune', 'Pachnai', 165, '06:30', ['Malshej Ghat', 'Khireshwar'], 'Fuel at Junnar', 'Village homestay'],
      ['Konkan Kada and return', 'Pachnai', 'Pune', 165, '05:30', ['Sunrise trek (optional)'], undefined, undefined],
    ]),
    addons: [addon('guide', 'Trek guide', 'Per booking', 800, 'booking')],
    policy: policy(7, 3, 50), images: imgs(D('harishchandragad'), D('bhandardara')), departures: deps('harishchandragad-offroad', [14, 35], 8, [5, 1]), rating: { avg: 4.7, count: 12 },
  }),
  ride({
    id: 'lonavala-night-ride', title: 'Lonavala Night Ride & Sunrise Breakfast', destination: 'Lonavala', from: 'Pune',
    stops: stops(['Pune', 'pune'], ['Lonavala', 'lonavala']), categories: ['night', 'weekend', 'beginner'], km: 140, days: 1, difficulty: 'Easy', basePrice: 1800,
    organizerId: 'org-nightowl', soloFriendly: true, groupBookings: true, minExperience: 'lt1', maxPerBooking: 6,
    description: 'Roll out at 11 pm, ride the old highway at a steady pace, watch sunrise over the valley and return after breakfast. Reflective gear is checked before departure.',
    experienceNote: 'Comfortable with night riding; no overtaking on the group ride.', bikeTypes: 'Any 125 cc+ motorcycle with working lights', roads: 'Highway and old highway; low traffic after midnight.', season: 'Year-round (weather permitting).',
    inclusions: ['Breakfast', 'Ride leader and sweep rider', 'Reflective vests'], exclusions: ['Fuel', 'Motorcycle hire'],
    itinerary: plan([['Pune to Lonavala and back', 'Pune', 'Pune', 140, '23:00', ['Lonavala sunrise point', 'Breakfast stop'], 'Fuel before departure', undefined]]),
    addons: [], policy: policy(2, 1, 50), images: imgs(D('lonavala'), MOTO), departures: deps('lonavala-night-ride', [4, 11, 18, 25], 20, [14, 9, 3, 0]), rating: { avg: 4.2, count: 44 },
  }),
  ride({
    id: 'bhandardara-first-tour', title: 'First Tour: Pune to Bhandardara', destination: 'Bhandardara', from: 'Pune',
    stops: stops(['Pune', 'pune'], ['Igatpuri', 'igatpuri'], ['Bhandardara', 'bhandardara']), categories: ['beginner', 'weekend'], km: 410, days: 2, difficulty: 'Easy', basePrice: 4900,
    organizerId: 'org-konkan', soloFriendly: true, groupBookings: true, minExperience: 'new', maxPerBooking: 6,
    description: 'Designed for riders on their first multi-day tour: short riding days, plenty of breaks, and a lakeside camp with a mentor for questions.',
    experienceNote: 'No touring experience needed.', bikeTypes: 'Any 125 cc+ motorcycle', roads: 'Good tarmac, light traffic.', season: 'August – February.',
    inclusions: ['Lakeside camp stay', 'Dinner and breakfast', 'Mentor rider and sweep rider'], exclusions: ['Fuel', 'Lunch', 'Motorcycle hire'],
    itinerary: plan([
      ['Pune to Bhandardara', 'Pune', 'Bhandardara', 205, '07:00', ['Igatpuri', 'Randha Falls'], 'Fuel at Sangamner', 'Lakeside camp'],
      ['Bhandardara to Pune', 'Bhandardara', 'Pune', 205, '09:00', ['Wilson Dam'], 'Fuel at Narayangaon', undefined],
    ]),
    addons: [addon('bike', 'Motorcycle hire (125–200 cc)', 'Per rider, 2 days', 2200)],
    policy: policy(5, 2, 50), images: imgs(D('bhandardara'), GREEN), departures: deps('bhandardara-first-tour', [8, 22, 36], 14, [6, 4, 0]), rating: { avg: 4.5, count: 33 },
  }),
  ride({
    id: 'ellora-heritage', title: 'Ellora & Daulatabad Heritage Ride', destination: 'Ellora Caves', from: 'Pune',
    stops: stops(['Pune', 'pune'], 'Ahilyanagar', 'Daulatabad', ['Ellora', 'ellora']), categories: ['heritage', 'weekend'], km: 490, days: 3, difficulty: 'Easy', basePrice: 9200,
    organizerId: 'org-konkan', soloFriendly: true, groupBookings: true, minExperience: 'lt1', maxPerBooking: 4,
    description: 'An easy highway ride to the Deccan’s rock-cut wonders with a guided tour of the Kailasa temple and Daulatabad fort.',
    experienceNote: 'Suitable for riders comfortable with highway speeds.', bikeTypes: 'Any 150 cc+ motorcycle', roads: 'National and state highway; good surface.', season: 'October – February.',
    inclusions: ['2 nights’ hotel', 'Breakfasts', 'Guided heritage walk', 'Ride leader'], exclusions: ['Fuel', 'Lunches and dinners', 'Entry tickets'],
    itinerary: plan([
      ['Pune to Chhatrapati Sambhajinagar', 'Pune', 'Sambhajinagar', 240, '06:30', ['Ahilyanagar breakfast'], 'Fuel at Ahilyanagar', 'City hotel'],
      ['Ellora and Daulatabad', 'Sambhajinagar', 'Sambhajinagar', 60, '09:00', ['Kailasa temple', 'Daulatabad fort'], undefined, 'City hotel'],
      ['Return to Pune', 'Sambhajinagar', 'Pune', 240, '07:30', [], 'Fuel at Ahilyanagar', undefined],
    ]),
    addons: [addon('guide', 'Private guide', 'Per booking', 1500, 'booking')],
    images: imgs(D('ellora'), D('panhala')), departures: deps('ellora-heritage', [19, 47], 12, [3, 0]), rating: { avg: 4.4, count: 14 },
  }),
  ride({
    id: 'kolhapur-panhala', title: 'Kolhapur & Panhala Heritage Trail', destination: 'Kolhapur', from: 'Pune',
    stops: stops(['Pune', 'pune'], ['Panhala', 'panhala'], ['Kolhapur', 'kolhapur']), categories: ['heritage', 'weekend'], km: 470, days: 2, difficulty: 'Easy', basePrice: 5200,
    organizerId: 'org-sahyadri', soloFriendly: true, groupBookings: true, minExperience: 'lt1', maxPerBooking: 4,
    description: 'Highway south to Kolhapur, up to Panhala Fort at sunset and a classic misal breakfast the next morning.',
    experienceNote: 'Highway riding at steady speeds.', bikeTypes: 'Any 150 cc+ motorcycle', roads: 'Four-lane highway; short climb to the fort.', season: 'October – March.',
    inclusions: ['1 night’s hotel', 'Breakfast', 'Ride leader'], exclusions: ['Fuel', 'Lunch and dinner'],
    itinerary: plan([
      ['Pune to Kolhapur via Panhala', 'Pune', 'Kolhapur', 235, '06:30', ['Satara', 'Panhala fort'], 'Fuel at Karad', 'Kolhapur hotel'],
      ['Kolhapur to Pune', 'Kolhapur', 'Pune', 235, '08:30', ['Mahalaxmi temple (optional)'], undefined, undefined],
    ]),
    images: imgs(D('panhala'), D('kolhapur')), departures: deps('kolhapur-panhala', [10, 24], 12, [2, 0]), rating: null,
  }),
  ride({
    id: 'tadoba-tour', title: 'Pune to Tadoba Safari Tour', destination: 'Tadoba', from: 'Pune',
    stops: stops(['Pune', 'pune'], 'Nagpur', ['Tadoba', 'tadoba']), categories: ['long', 'beginner'], km: 840, days: 5, difficulty: 'Moderate', basePrice: 21500,
    organizerId: 'org-sahyadri', soloFriendly: true, groupBookings: true, minExperience: '1to3', maxPerBooking: 4,
    description: 'Ride across Maharashtra to Tadoba with two jungle safaris booked as part of the tour. Long highway days with frequent breaks.',
    experienceNote: 'Comfortable with 350+ km highway days.', bikeTypes: 'Touring motorcycle, 250 cc or larger', roads: 'National highways; heat can be intense in summer.', season: 'October – March.',
    inclusions: ['4 nights’ accommodation', 'Breakfasts and dinners', '2 safari slots', 'Ride leader, sweep rider, van'], exclusions: ['Fuel', 'Lunches', 'Safari camera fees'],
    itinerary: plan([
      ['Pune to Chhatrapati Sambhajinagar', 'Pune', 'Sambhajinagar', 240, '06:00', [], 'Fuel at Ahilyanagar', 'City hotel'],
      ['Sambhajinagar to Nagpur', 'Sambhajinagar', 'Nagpur', 480, '06:00', ['Lonar crater (optional)'], 'Fuel at Jalna', 'Nagpur hotel'],
      ['Nagpur to Tadoba', 'Nagpur', 'Tadoba', 140, '08:00', ['Afternoon safari'], undefined, 'Tadoba resort'],
      ['Safari day', 'Tadoba', 'Tadoba', 0, '05:30', ['Morning safari'], undefined, 'Tadoba resort'],
      ['Return (ride or van)', 'Tadoba', 'Pune', 700, '06:00', [], undefined, undefined],
    ]),
    addons: [addon('tee', 'Tour T-shirt', 'One per rider', 600)],
    policy: policy(14, 7, 50), images: imgs(D('tadoba'), GREEN), departures: deps('tadoba-tour', [27, 56], 10, [4, 0]), rating: { avg: 4.6, count: 9 },
  }),
]

export const COLLECTIONS: { id: string; title: string; blurb: string; rideIds: string[] }[] = [
  { id: 'first-tours', title: 'Great first tours', blurb: 'Easy pace, supported groups', rideIds: ['bhandardara-first-tour', 'mumbai-mahabaleshwar', 'lonavala-night-ride', 'kolhapur-panhala'] },
  { id: 'coast', title: 'Coast & beaches', blurb: 'Sea air and open roads', rideIds: ['pune-goa-coastal', 'pune-konkan-escape'] },
  { id: 'himalaya', title: 'Himalayan dreams', blurb: 'High passes for experienced riders', rideIds: ['manali-leh', 'spiti-expedition'] },
  { id: 'forts', title: 'Forts & caves', blurb: 'Ride through history', rideIds: ['sahyadri-fort-trail', 'ellora-heritage', 'kolhapur-panhala'] },
]

export const POPULAR_DESTINATIONS: { name: string; match: string; image?: string; hue: number }[] = [
  { name: 'Goa', match: 'goa', image: D('tarkarli'), hue: 195 },
  { name: 'Konkan coast', match: 'konkan', image: D('ganpatipule'), hue: 200 },
  { name: 'Mahabaleshwar', match: 'mahabaleshwar', image: D('mahabaleshwar'), hue: 140 },
  { name: 'Leh, Ladakh', match: 'leh', image: SNOW, hue: 215 },
  { name: 'Spiti Valley', match: 'spiti', image: RIDER, hue: 24 },
  { name: 'Raigad Fort', match: 'raigad', image: D('raigad'), hue: 20 },
]

export const SAMPLE_DISCLAIMER = 'Sample data — operators, prices, dates and ratings on this page are invented for the prototype. No real bookings or payments are made.'
