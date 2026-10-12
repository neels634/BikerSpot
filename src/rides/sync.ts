// Keeps the store's ride list in step with the backend for the signed-in rider. The store's copy doubles as an
// offline cache: if the backend can't be reached, the last loaded rides stay visible.
import { useStore } from '../store'
import * as api from './api'
import { isDeviceOnly } from './map'
import { loadMyShowcase } from '../showcase/sync'

export async function loadMyRides() {
  const { userId } = useStore.getState()
  if (!userId) return
  try {
    const server = await api.fetchRides(userId)
    // Rides logged on this device before rides moved to the backend: upload once, then point highlights at the new ids.
    const local = useStore.getState().rides.filter(isDeviceOnly)
    if (local.length) {
      const moved = await api.uploadDeviceRides(local)
      useStore.getState().setRides([...moved.map((m) => m.to), ...server], Object.fromEntries(moved.map((m) => [m.from, m.to.id])))
      useStore.getState().say(`Moved ${moved.length} ride${moved.length === 1 ? '' : 's'} from this device to your account`)
    } else {
      useStore.getState().setRides(server)
    }
  } catch {
    /* keep the cached rides; the next sign-in or reload retries */
  }
}

let started = false
let lastUser: string | null = null
export function initRidesSync() {
  if (started) return
  started = true
  const check = (userId: string | null) => {
    if (userId === lastUser) return
    lastUser = userId
    // Garage highlights can point at rides, so they sync once rides (and any device-only ones) are in the account.
    if (userId) void loadMyRides().then(loadMyShowcase)
  }
  check(useStore.getState().userId)
  useStore.subscribe((s) => check(s.userId))
}
