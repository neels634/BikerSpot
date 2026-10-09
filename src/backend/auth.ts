// Real accounts (Supabase Auth, email + password). The backend session is the source of truth; this module
// mirrors the signed-in rider into the app store (`session`, `userId`, profile name/bio/location).
import { create } from 'zustand'
import { useStore, type SignedInRider } from '../store'
import { toProfileRow, validateProfile, type ProfileDetails } from '../profile/fields'
import { Capacitor } from '@capacitor/core'
import { backendReady, friendlyError, landingHash, supabase } from './supabase'

export const USERNAME_RE = /^[a-z0-9_.]{3,20}$/

/**
 * `ready` turns true once the saved session (if any) has been checked, so routes don't flash the login page.
 * `recovery` is true after the rider opened a password-reset link: they are signed in only to choose a new password.
 */
export const useAuth = create<{ ready: boolean; recovery: boolean }>(() => ({ ready: !backendReady, recovery: /type=recovery/.test(landingHash) }))

const RIDER_SELECT = 'id, username, display_name, bio, location, hue, about, avatar_url, riding_since, riding_style, interests, bike, onboarded'
type RiderRow = { id: string; username: string; display_name: string; bio: string; location: string; hue: number; about: string | null; avatar_url: string | null; riding_since: number | null; riding_style: string | null; interests: string[] | null; bike: string | null; onboarded: boolean | null }
const toSignedIn = (d: RiderRow): SignedInRider => ({
  id: d.id, username: d.username, displayName: d.display_name, bio: d.bio, location: d.location, hue: d.hue,
  about: d.about ?? '', avatarUrl: d.avatar_url, ridingSince: d.riding_since, ridingStyle: d.riding_style ?? '', interests: d.interests ?? [], bike: d.bike ?? '',
  // Before the profile_details migration runs there is no `onboarded` column; never block riders on it.
  onboarded: d.onboarded ?? true,
})

async function loadRider(userId: string) {
  let { data, error } = await supabase.from('profiles').select(RIDER_SELECT).eq('id', userId).single<RiderRow>()
  // Database without the profile_details migration yet: load the basic profile instead of signing the rider out.
  if (error?.code === '42703') ({ data, error } = await supabase.from('profiles').select('id, username, display_name, bio, location, hue').eq('id', userId).single<RiderRow>())
  if (error || !data) {
    // A session without a profile can't use the app; sign out rather than show a broken state.
    await supabase.auth.signOut()
    useStore.getState().signOut()
  } else {
    useStore.getState().signIn(toSignedIn(data))
  }
  useAuth.setState({ ready: true })
}

let started = false
export function initAuth() {
  if (started || !backendReady) {
    if (!backendReady) useStore.getState().signOut()
    return
  }
  started = true
  supabase.auth.onAuthStateChange((event, session) => {
    // Supabase advises against awaiting other Supabase calls inside this callback, so defer the profile load.
    if (event === 'PASSWORD_RECOVERY') useAuth.setState({ recovery: true })
    if (session?.user && (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'USER_UPDATED' || event === 'PASSWORD_RECOVERY')) {
      setTimeout(() => void loadRider(session.user.id), 0)
    } else if (!session) {
      useStore.getState().signOut()
      useAuth.setState({ ready: true })
    }
  })
}

export async function signInWithEmail(email: string, password: string): Promise<string | null> {
  if (!backendReady) return 'BikerSpot isn’t connected to its backend yet.'
  if (!email.trim() || !password) return 'Enter your email and password.'
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
  return error ? friendlyError(error, 'Couldn’t sign in. Try again.') : null
}

export type SignUpResult = { ok: true; needsConfirmation: boolean } | { ok: false; error: string }

export async function signUp(input: { email: string; password: string; username: string; displayName: string }): Promise<SignUpResult> {
  if (!backendReady) return { ok: false, error: 'BikerSpot isn’t connected to its backend yet.' }
  const username = input.username.trim().toLowerCase()
  const displayName = input.displayName.trim()
  if (!displayName) return { ok: false, error: 'Display name is required.' }
  if (displayName.length > 40) return { ok: false, error: 'Display name can be at most 40 characters.' }
  if (!USERNAME_RE.test(username)) return { ok: false, error: 'Username must be 3–20 characters: lowercase letters, numbers, dot or underscore.' }
  if (!/^\S+@\S+\.\S+$/.test(input.email.trim())) return { ok: false, error: 'Enter a valid email address.' }
  if (input.password.length < 8) return { ok: false, error: 'Password must be at least 8 characters.' }

  const free = await supabase.rpc('username_available', { name: username })
  if (free.error) return { ok: false, error: friendlyError(free.error) }
  if (!free.data) return { ok: false, error: 'That username is already taken.' }

  const { data, error } = await supabase.auth.signUp({
    email: input.email.trim(),
    password: input.password,
    options: { data: { username, display_name: displayName } },
  })
  if (error) return { ok: false, error: friendlyError(error, 'Couldn’t create your account. Try again.') }
  // With email confirmation on (Supabase's default) there is no session until the rider clicks the link.
  return { ok: true, needsConfirmation: !data.session }
}

/**
 * Emails a password-reset link. Always reports success so the form doesn't reveal which emails have accounts.
 * In the Android/iOS app the link can't come back into the app, so it opens the website (Supabase's Site URL),
 * which then shows the "choose a new password" page.
 */
export async function requestPasswordReset(email: string): Promise<string | null> {
  if (!backendReady) return 'BikerSpot isn’t connected to its backend yet.'
  if (!/^\S+@\S+\.\S+$/.test(email.trim())) return 'Enter the email you signed up with.'
  const redirectTo = Capacitor.isNativePlatform() ? undefined : `${location.origin}/reset-password`
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), redirectTo ? { redirectTo } : undefined)
  if (error && /rate limit|seconds/i.test(error.message)) return 'Too many reset emails. Wait a minute and try again.'
  if (error && /fetch|network/i.test(error.message)) return friendlyError(error)
  return null
}

/** Why a reset link didn't work, read from the fragment Supabase adds on failure (e.g. an expired link). */
export function resetLinkError(): string | null {
  const p = new URLSearchParams(landingHash.replace(/^#/, ''))
  if (!p.get('error') && !p.get('error_code')) return null
  return p.get('error_code') === 'otp_expired' ? 'This reset link has expired or was already used.' : (p.get('error_description')?.replace(/\+/g, ' ') ?? 'This reset link isn’t valid.')
}

export async function setNewPassword(password: string): Promise<string | null> {
  if (password.length < 8) return 'Password must be at least 8 characters.'
  const { error } = await supabase.auth.updateUser({ password })
  if (error) return /different from the old/i.test(error.message) ? 'Choose a password different from your old one.' : friendlyError(error, 'Couldn’t change your password. Request a new link and try again.')
  useAuth.setState({ recovery: false })
  return null
}

export async function signOut() {
  await supabase.auth.signOut().catch(() => {})
  useStore.getState().signOut()
}

/** Saves the rider's public profile to the backend, then mirrors it locally. Optionally marks setup as finished. */
export async function saveProfile(p: ProfileDetails, opts: { finishSetup?: boolean } = {}): Promise<string | null> {
  const userId = useStore.getState().userId
  if (!userId) return 'You’re signed out.'
  const invalid = validateProfile(p)
  if (invalid) return invalid
  const row = { ...toProfileRow(p), ...(opts.finishSetup && { onboarded: true }) }
  const { data, error } = await supabase.from('profiles').update(row).eq('id', userId).select(RIDER_SELECT).single()
  if (error || !data) return friendlyError(error, 'Couldn’t save your profile. Try again.')
  useStore.getState().signIn(toSignedIn(data as RiderRow))
  return null
}

/** "Skip for now" on the setup page: don't ask again; details can be added later from Edit profile. */
export async function skipProfileSetup(): Promise<void> {
  const userId = useStore.getState().userId
  useStore.setState({ onboarded: true })
  if (userId) await supabase.from('profiles').update({ onboarded: true }).eq('id', userId)
}
