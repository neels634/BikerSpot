// Rider profile details: the choices offered in the profile form and validation that mirrors the database checks
// in supabase/migrations/*_profile_details.sql. Pure: no React, no storage.

export const RIDING_STYLES = ['Adventure', 'Touring', 'Cruising', 'Sport', 'Commuting', 'Off-road', 'Café racer / retro'] as const

export const INTERESTS = [
  'Mountains', 'Coastal roads', 'Weekend rides', 'Long tours', 'Off-road', 'Photography',
  'Group rides', 'Solo rides', 'Night rides', 'Track days', 'Camping', 'Maintenance & mods',
] as const
export const MAX_INTERESTS = 8

export interface ProfileDetails {
  displayName: string
  location: string
  bio: string
  about: string
  ridingSince: number | null
  ridingStyle: string
  interests: string[]
  bike: string
  avatarUrl: string | null
}

export const AVATAR_MAX_BYTES = 60_000

export function validateProfile(p: ProfileDetails, thisYear = new Date().getFullYear()): string | null {
  if (!p.displayName.trim()) return 'Display name is required.'
  if (p.displayName.trim().length > 40) return 'Display name can be at most 40 characters.'
  if (p.location.length > 60) return 'Location can be at most 60 characters.'
  if (p.bio.length > 120) return 'Bio can be at most 120 characters.'
  if (p.about.length > 600) return '“About me” can be at most 600 characters.'
  if (p.ridingSince !== null && (!Number.isInteger(p.ridingSince) || p.ridingSince < 1950 || p.ridingSince > thisYear)) return `Riding since must be a year between 1950 and ${thisYear}.`
  if (p.ridingStyle.length > 40) return 'Riding style can be at most 40 characters.'
  if (p.interests.length > MAX_INTERESTS) return `Pick up to ${MAX_INTERESTS} interests.`
  if (p.bike.length > 80) return 'Bike name can be at most 80 characters.'
  if (p.avatarUrl && (!p.avatarUrl.startsWith('data:image/jpeg;base64,') || p.avatarUrl.length > AVATAR_MAX_BYTES)) return 'That photo is too large. Try a different one.'
  return null
}

/** Columns written to `profiles` (trimmed). */
export function toProfileRow(p: ProfileDetails) {
  return {
    display_name: p.displayName.trim(), location: p.location.trim(), bio: p.bio.trim(), about: p.about.trim(),
    riding_since: p.ridingSince, riding_style: p.ridingStyle.trim(), interests: p.interests.map((i) => i.trim()).filter(Boolean),
    bike: p.bike.trim(), avatar_url: p.avatarUrl,
  }
}

/** "Riding since 2019 · 7 years" */
export function ridingSinceLabel(year: number | null | undefined, thisYear = new Date().getFullYear()) {
  if (!year) return ''
  const n = thisYear - year
  return n <= 0 ? `Riding since ${year}` : `Riding since ${year} · ${n} year${n === 1 ? '' : 's'}`
}
