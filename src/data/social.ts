import type { Community, Post, Rider } from './types'

export const riders: Rider[] = [
  { username: 'neelrides', name: 'Neel Chandel', hue: 18, bio: 'Rider | Explorer | Learner', bike: 'Triumph Scrambler 400 X', location: 'Pune, MH' },
  { username: 'aarav.rides', name: 'Aarav Kulkarni', hue: 210, bio: 'Himalayan 450 · Sahyadri forts collector.', bike: 'Royal Enfield Himalayan 450', location: 'Pune, MH' },
  { username: 'meera_moto', name: 'Meera Joshi', hue: 330, bio: 'Konkan coast chaser. Always one more beach.', bike: 'KTM 390 Adventure', location: 'Mumbai, MH' },
  { username: 'sahyadri_sam', name: 'Sameer Patil', hue: 140, bio: 'Monsoon ride addict. Ride report writer.', bike: 'Royal Enfield Classic 350', location: 'Kolhapur, MH' },
  { username: 'twisty_tanvi', name: 'Tanvi Deshmukh', hue: 280, bio: 'Corners, chai, repeat.', bike: 'KTM 390 Duke', location: 'Nashik, MH' },
  { username: 'ghat_guru', name: 'Rohan Naik', hue: 45, bio: 'Touring since 2012. Ask me about luggage setups.', bike: 'Royal Enfield Super Meteor 650', location: 'Nagpur, MH' },
  { username: 'konkan_kabir', name: 'Kabir Shinde', hue: 190, bio: 'Photographer. Sunrise rides only.', bike: 'Triumph Speed 400', location: 'Ratnagiri, MH' },
]

export const riderByUsername = (u: string) => riders.find((r) => r.username === u)

export const communities: Community[] = [
  { id: 'b-royal-enfield', name: 'Royal Enfield Riders', kind: 'Motorcycle', brand: 'Royal Enfield', visibility: 'public', description: 'Owners and fans of Royal Enfield motorcycles. Mods, service tips, trip reports and buying advice.', rules: ['Be respectful', 'No spam or resale ads'], members: 124000, hue: 24, owner: 'aarav.rides', official: true, group: 'brand' },
  { id: 'b-yamaha', name: 'Yamaha Riders', kind: 'Motorcycle', brand: 'Yamaha', visibility: 'public', description: 'Owners and fans of Yamaha motorcycles. Mods, service tips, trip reports and buying advice.', rules: ['Be respectful', 'No spam or resale ads'], members: 98000, hue: 222, owner: 'aarav.rides', official: true, group: 'brand' },
  { id: 'b-honda', name: 'Honda Riders', kind: 'Motorcycle', brand: 'Honda', visibility: 'public', description: 'Owners and fans of Honda motorcycles. Mods, service tips, trip reports and buying advice.', rules: ['Be respectful', 'No spam or resale ads'], members: 76000, hue: 355, owner: 'aarav.rides', official: true, group: 'brand' },
  { id: 'b-ktm', name: 'KTM Riders', kind: 'Motorcycle', brand: 'KTM', visibility: 'public', description: 'Owners and fans of KTM motorcycles. Mods, service tips, trip reports and buying advice.', rules: ['Be respectful', 'No spam or resale ads'], members: 62000, hue: 24, owner: 'aarav.rides', official: true, group: 'brand' },
  { id: 'b-bajaj-pulsar', name: 'Bajaj Pulsar Riders', kind: 'Motorcycle', brand: 'Bajaj Pulsar', visibility: 'public', description: 'Owners and fans of Bajaj Pulsar motorcycles. Mods, service tips, trip reports and buying advice.', rules: ['Be respectful', 'No spam or resale ads'], members: 58000, hue: 215, owner: 'aarav.rides', official: true, group: 'brand' },
  { id: 'b-tvs', name: 'TVS Riders', kind: 'Motorcycle', brand: 'TVS', visibility: 'public', description: 'Owners and fans of TVS motorcycles. Mods, service tips, trip reports and buying advice.', rules: ['Be respectful', 'No spam or resale ads'], members: 46000, hue: 5, owner: 'aarav.rides', official: true, group: 'brand' },
  { id: 'b-triumph', name: 'Triumph Riders', kind: 'Motorcycle', brand: 'Triumph', visibility: 'public', description: 'Owners and fans of Triumph motorcycles. Mods, service tips, trip reports and buying advice.', rules: ['Be respectful', 'No spam or resale ads'], members: 32000, hue: 210, owner: 'aarav.rides', official: true, group: 'brand' },
  { id: 'b-bmw-motorrad', name: 'BMW Motorrad Riders', kind: 'Motorcycle', brand: 'BMW Motorrad', visibility: 'public', description: 'Owners and fans of BMW Motorrad motorcycles. Mods, service tips, trip reports and buying advice.', rules: ['Be respectful', 'No spam or resale ads'], members: 28000, hue: 215, owner: 'aarav.rides', official: true, group: 'brand' },
  { id: 'b-kawasaki', name: 'Kawasaki Riders', kind: 'Motorcycle', brand: 'Kawasaki', visibility: 'public', description: 'Owners and fans of Kawasaki motorcycles. Mods, service tips, trip reports and buying advice.', rules: ['Be respectful', 'No spam or resale ads'], members: 26000, hue: 130, owner: 'aarav.rides', official: true, group: 'brand' },
  { id: 'b-ducati', name: 'Ducati Riders', kind: 'Motorcycle', brand: 'Ducati', visibility: 'public', description: 'Owners and fans of Ducati motorcycles. Mods, service tips, trip reports and buying advice.', rules: ['Be respectful', 'No spam or resale ads'], members: 24000, hue: 0, owner: 'aarav.rides', official: true, group: 'brand' },
  { id: 'b-aprilia', name: 'Aprilia Riders', kind: 'Motorcycle', brand: 'Aprilia', visibility: 'public', description: 'Owners and fans of Aprilia motorcycles. Mods, service tips, trip reports and buying advice.', rules: ['Be respectful', 'No spam or resale ads'], members: 18000, hue: 350, owner: 'aarav.rides', official: true, group: 'brand' },
  { id: 'b-suzuki', name: 'Suzuki Riders', kind: 'Motorcycle', brand: 'Suzuki', visibility: 'public', description: 'Owners and fans of Suzuki motorcycles. Mods, service tips, trip reports and buying advice.', rules: ['Be respectful', 'No spam or resale ads'], members: 16000, hue: 215, owner: 'aarav.rides', official: true, group: 'brand' },
  { id: 'y-uk07', name: 'The UK07 Rider', kind: 'Fan space', visibility: 'public', description: 'Fan discussion about The UK07 Rider and their rides and videos.', rules: ['Discussion only — no harassment of creators'], members: 212000, hue: 340, owner: 'meera_moto', group: 'creator', note: 'Unofficial fan community. Not affiliated with or endorsed by the creator.' },
  { id: 'y-js-films', name: 'JS Films', kind: 'Fan space', visibility: 'public', description: 'Fan discussion about JS Films and their rides and videos.', rules: ['Discussion only — no harassment of creators'], members: 184000, hue: 340, owner: 'meera_moto', group: 'creator', note: 'Unofficial fan community. Not affiliated with or endorsed by the creator.' },
  { id: 'y-mumbiker-nikhil', name: 'Mumbiker Nikhil', kind: 'Fan space', visibility: 'public', description: 'Fan discussion about Mumbiker Nikhil and their rides and videos.', rules: ['Discussion only — no harassment of creators'], members: 156000, hue: 340, owner: 'meera_moto', group: 'creator', note: 'Unofficial fan community. Not affiliated with or endorsed by the creator.' },
  { id: 'himalayan', name: 'Royal Enfield Himalayan', kind: 'Motorcycle', brand: 'Royal Enfield', style: 'Adventure', visibility: 'public', description: 'Owners and fans of the Himalayan — 411, Scram and 450. Mods, service tips, trip reports.', rules: ['Be respectful', 'No spam or resale ads', 'Tag trip reports with the route'], members: 12840, hue: 24, owner: 'aarav.rides' , group: 'model' },
  { id: 'scrambler400x', name: 'Triumph Scrambler 400 X', kind: 'Motorcycle', brand: 'Triumph', style: 'Scrambler', visibility: 'public', description: 'Everything Scrambler 400 X: accessories, off-road setups, long-term reviews.', rules: ['Be respectful', 'Share sources for technical claims'], members: 4210, hue: 12, owner: 'neelrides' , group: 'model' },
  { id: 'duke', name: 'KTM Duke Riders', kind: 'Motorcycle', brand: 'KTM', style: 'Street', visibility: 'public', description: 'Duke 200/250/390 discussions, tuning, track days and city riding.', rules: ['No dangerous stunt videos', 'Be kind to new riders'], members: 9330, hue: 28, owner: 'twisty_tanvi' , group: 'model' },
  { id: 'classic', name: 'Royal Enfield Classic', kind: 'Motorcycle', brand: 'Royal Enfield', style: 'Cruiser', visibility: 'public', description: 'The thump never goes out of style. Classic 350 and 500 owners welcome.', rules: ['Be respectful'], members: 15560, hue: 40, owner: 'sahyadri_sam' , group: 'model' },
  { id: 'western-ghats', name: 'Western Ghats Explorers', kind: 'Riding interest', style: 'Scenic', location: 'Maharashtra', visibility: 'public', description: 'Passes, plateaus and monsoon riding safety. Share conditions and detours.', rules: ['Share current road conditions with dates', 'Ride safe in rain'], members: 7120, hue: 150, owner: 'sahyadri_sam' , group: 'interest' },
  { id: 'konkan', name: 'Konkan Coast Riders', kind: 'Riding interest', style: 'Coastal', location: 'Konkan', visibility: 'public', description: 'Beach roads, ferry timings, homestay recommendations.', rules: ['Share ferry timings when you can'], members: 5480, hue: 195, owner: 'meera_moto' , group: 'interest' },
  { id: 'touring101', name: 'Touring 101', kind: 'Riding interest', style: 'Touring', location: 'India', visibility: 'public', description: 'Luggage, planning, fatigue management and long-distance know-how.', rules: ['No gear affiliate links'], members: 6940, hue: 260, owner: 'ghat_guru' , group: 'interest' },
  { id: 'pune-weekenders', name: 'Pune Weekend Riders', kind: 'Friend group', location: 'Pune', visibility: 'private', description: 'A private crew that rolls out from Pune every Sunday at 5:30am.', rules: ['RSVP in the ride post', 'Helmets always'], members: 18, hue: 18, owner: 'aarav.rides' , group: 'friends' },
]

const h = 3600_000
const now = Date.now()

export const seedPosts: Post[] = [
  { id: 'p1', author: 'aarav.rides', communityId: 'himalayan', type: 'ride', content: 'Sunrise at Sinhagad was worth the 4:30am alarm. Roads were empty until 7. Pithla-bhakri after, obviously. 🏍️', routeId: 'pune-sinhagad', hue: 24, createdAt: now - 1.2 * h, likes: 128, reposts: 9, commentCount: 14 },
  { id: 'p2', author: 'meera_moto', communityId: 'konkan', type: 'question', content: 'Heading Mumbai → Tarkarli next month. Anyone done it in two days with a 390 Adventure? Where did you break the journey?', createdAt: now - 3 * h, likes: 54, reposts: 3, commentCount: 22 },
  { id: 'p3', author: 'sahyadri_sam', communityId: 'western-ghats', type: 'text', content: 'PSA: Tamhini Ghat has fresh moss patches near the second hairpin after yesterday\'s rain. Ride slow, keep off the paint lines.', createdAt: now - 5 * h, likes: 311, reposts: 64, commentCount: 38 },
  { id: 'p4', author: 'twisty_tanvi', communityId: 'duke', type: 'image', content: 'New sprocket combo on the 390 — city pickup feels sharper, highway is a touch busier at 100. Worth it? Thoughts welcome.', hue: 280, createdAt: now - 8 * h, likes: 97, reposts: 5, commentCount: 41 },
  { id: 'p5', author: 'ghat_guru', communityId: 'touring101', type: 'text', content: 'Long-ride tip: stop every 90 minutes even if you feel fine. Fatigue arrives before you notice it. Hydrate, stretch, look far.', createdAt: now - 20 * h, likes: 442, reposts: 120, commentCount: 56 },
  { id: 'p6', author: 'konkan_kabir', communityId: 'konkan', type: 'route', content: 'Harihareshwar coast road is smooth as butter right now. Slight diversion near Bagmandla due to ferry maintenance.', routeId: 'pune-harihareshwar', hue: 190, createdAt: now - 26 * h, likes: 76, reposts: 11, commentCount: 8 },
  { id: 'p7', author: 'aarav.rides', type: 'text', content: 'Hot take: the best motorcycle accessory is a good set of rain pants.', createdAt: now - 30 * h, likes: 203, reposts: 18, commentCount: 31 },
  { id: 'p8', author: 'sahyadri_sam', communityId: 'classic', type: 'question', content: 'Classic 350 owners — how often are you changing engine oil on a mix of city + ghat riding? Manual says 5000 km, but I\'ve heard mixed advice.', createdAt: now - 44 * h, likes: 38, reposts: 1, commentCount: 27 },
]

seedPosts.push(
  { id: 'p9', author: 'twisty_tanvi', communityId: 'b-ktm', type: 'review', content: '5,000 km on my 390 Duke: the engine is a riot, but the stock seat gets painful after two hours. Aftermarket seat is on the way.', createdAt: now - 12 * h, likes: 66, reposts: 4, commentCount: 12 },
  { id: 'p10', author: 'aarav.rides', communityId: 'pune-weekenders', type: 'event', content: 'Sunday ride: Pune → Sinhagad sunrise run. Meet at Khadakwasla at 5:30am, breakfast stop on the way back. RSVP below.', routeId: 'pune-sinhagad', createdAt: now - 9 * h, likes: 14, reposts: 0, commentCount: 6 },
)

export const seedComments: Record<string, { id: string; author: string; content: string; createdAt: number }[]> = {
  p1: [
    { id: 'c1', author: 'meera_moto', content: 'That light! Which lens?', createdAt: now - 1 * h },
    { id: 'c2', author: 'ghat_guru', content: 'Pro tip: park below and walk the last bit — gets crowded.', createdAt: now - 0.8 * h },
  ],
  p2: [
    { id: 'c3', author: 'konkan_kabir', content: 'Break at Ganpatipule. Reach by 5pm before the light drops on coast roads.', createdAt: now - 2 * h },
  ],
  p3: [
    { id: 'c4', author: 'aarav.rides', content: 'Thanks for the heads up. Posting this to the weekend group.', createdAt: now - 4 * h },
  ],
}

export const notificationsSeed = [
  { id: 'n1', type: 'like', text: 'Aarav Kulkarni liked your post', link: '/', ago: 0.5 * h },
  { id: 'n2', type: 'comment', text: 'Meera Joshi replied to your comment in Konkan Coast Riders', link: '/community/konkan', ago: 2 * h },
  { id: 'n3', type: 'invite', text: 'Aarav Kulkarni invited you to Pune Weekend Riders', link: '/community/pune-weekenders', ago: 6 * h },
  { id: 'n4', type: 'achievement', text: 'Achievement unlocked: First Ride', link: '/profile?tab=badges', ago: 20 * h },
  { id: 'n5', type: 'follow', text: 'Tanvi Deshmukh started following you', link: '/u/twisty_tanvi', ago: 30 * h },
]
