// "Detect my location" for the profile city. Asks for location only when the rider taps the button.
// Native app: @capacitor/geolocation (the OS shows its permission prompt). Browser: navigator.geolocation.
// Uses approximate accuracy (city level is all we need) and keeps the coordinates on the device.
import { Capacitor } from '@capacitor/core'
import { Geolocation } from '@capacitor/geolocation'
import { nearestCity, type CityMatch } from './cities'

const OPTIONS = { enableHighAccuracy: false, timeout: 15000, maximumAge: 10 * 60 * 1000 }

export class LocateError extends Error {}

async function position(): Promise<{ lat: number; lon: number }> {
  if (Capacitor.isNativePlatform()) {
    let perm = await Geolocation.checkPermissions()
    if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
      perm = await Geolocation.requestPermissions({ permissions: ['coarseLocation'] })
    }
    if (perm.location === 'denied' && perm.coarseLocation === 'denied') {
      throw new LocateError('Location is turned off for BikerSpot. Allow it in your phone’s Settings → Apps → BikerSpot → Permissions, or type your city.')
    }
    const p = await Geolocation.getCurrentPosition(OPTIONS)
    return { lat: p.coords.latitude, lon: p.coords.longitude }
  }
  if (!('geolocation' in navigator)) throw new LocateError('This browser can’t share your location. Type your city instead.')
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
      (e) => reject(new LocateError(
        e.code === e.PERMISSION_DENIED ? 'Location access was blocked. Allow it for this site in your browser settings, or type your city.'
          : e.code === e.TIMEOUT ? 'Finding your location took too long. Try again outdoors, or type your city.'
            : 'Couldn’t find your location. Type your city instead.',
      )),
      OPTIONS,
    )
  })
}

/** Finds the rider's city. Throws LocateError with a rider-facing message when it can't. */
export async function detectCity(): Promise<CityMatch> {
  let pos: { lat: number; lon: number }
  try {
    pos = await position()
  } catch (e) {
    if (e instanceof LocateError) throw e
    const m = e instanceof Error ? e.message : ''
    if (/denied|permission/i.test(m)) throw new LocateError('Location is turned off for BikerSpot. Allow it in your phone’s Settings, or type your city.')
    if (/disabled|services/i.test(m)) throw new LocateError('Location services are off on this phone. Turn them on, or type your city.')
    throw new LocateError('Couldn’t find your location. Type your city instead.')
  }
  const match = nearestCity(pos.lat, pos.lon)
  if (!match) throw new LocateError('Your location isn’t near a city we know yet. Type your city instead.')
  return match
}
