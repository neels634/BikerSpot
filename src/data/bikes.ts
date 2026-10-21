import type { Achievement, Bike } from './types'

// Motorcycle models riders can pick for their garage, ride log, booking and planner (the planner reads the category
// for terrain and range advice). Names only: no specs, prices or reviews are kept in the app.

export const bikes: Bike[] = [
  { id: 'himalayan-450', brand: 'Royal Enfield', model: 'Himalayan 450', category: 'Adventure', hue: 24 },
  { id: 'classic-350', brand: 'Royal Enfield', model: 'Classic 350', category: 'Cruiser', hue: 40 },
  { id: 'hunter-350', brand: 'Royal Enfield', model: 'Hunter 350', category: 'Naked', hue: 36 },
  { id: 'interceptor-650', brand: 'Royal Enfield', model: 'Interceptor 650', category: 'Retro', hue: 30 },
  { id: 'super-meteor-650', brand: 'Royal Enfield', model: 'Super Meteor 650', category: 'Cruiser', hue: 20 },
  { id: 'scrambler-400x', brand: 'Triumph', model: 'Scrambler 400 X', category: 'Scrambler', hue: 12 },
  { id: 'speed-400', brand: 'Triumph', model: 'Speed 400', category: 'Naked', hue: 8 },
  { id: 'duke-390', brand: 'KTM', model: '390 Duke', category: 'Naked', hue: 28 },
  { id: 'adv-390', brand: 'KTM', model: '390 Adventure', category: 'Adventure', hue: 35 },
  { id: 'adv-250', brand: 'KTM', model: '250 Adventure', category: 'Adventure', hue: 38 },
  { id: 'cb350', brand: 'Honda', model: 'CB350', category: 'Retro', hue: 0 },
  { id: 'pulsar-ns200', brand: 'Bajaj', model: 'Pulsar NS200', category: 'Naked', hue: 215 },
  { id: 'r15-v4', brand: 'Yamaha', model: 'R15 V4', category: 'Sports', hue: 230 },
  { id: 'vstrom-sx', brand: 'Suzuki', model: 'V-Strom SX', category: 'Adventure', hue: 190 },
  { id: 'splendor', brand: 'Hero', model: 'Splendor+', category: 'Commuter', hue: 140 },
  { id: 'g310gs', brand: 'BMW', model: 'G 310 GS', category: 'Adventure', hue: 215 },
  { id: 'f77', brand: 'Ultraviolette', model: 'F77', category: 'Electric', hue: 270 },
]

export const bikeById = (id: string) => bikes.find((b) => b.id === id)
export const bikeName = (id?: string) => {
  const b = id ? bikeById(id) : undefined
  return b ? `${b.brand} ${b.model}` : undefined
}

export const achievements: Achievement[] = [
  { id: 'first-ride', name: 'First Ride', description: 'Log your first completed ride.', rule: 'At least 1 completed ride on record.', kind: 'rides', target: 1, icon: 'flag' },
  { id: 'ten-rides', name: 'Regular', description: 'Complete 10 rides.', rule: 'At least 10 completed rides on record.', kind: 'rides', target: 10, icon: 'flame' },
  { id: 'km-100', name: '100 km Milestone', description: 'Ride 100 km in total.', rule: 'Sum of distance of completed, non-deleted rides ≥ 100 km.', kind: 'distance', target: 100, icon: 'road' },
  { id: 'km-500', name: '500 km Club', description: 'Ride 500 km in total.', rule: 'Sum of distance of completed, non-deleted rides ≥ 500 km.', kind: 'distance', target: 500, icon: 'road' },
  { id: 'km-1000', name: '1,000 km Club', description: 'Ride 1,000 km in total.', rule: 'Sum of distance of completed, non-deleted rides ≥ 1,000 km.', kind: 'distance', target: 1000, icon: 'road' },
  { id: 'explorer-5', name: 'Explorer', description: 'Visit 5 different destinations.', rule: 'At least 5 distinct destinations stamped.', kind: 'explore', target: 5, icon: 'compass' },
  { id: 'explorer-10', name: 'Trailblazer', description: 'Visit 10 different destinations.', rule: 'At least 10 distinct destinations stamped.', kind: 'explore', target: 10, icon: 'mountain' },
]
