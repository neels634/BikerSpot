// The one Supabase client. Configure it with VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (see .env.example).
// The anon key is public by design: what each rider may read or write is enforced by row level security
// in supabase/migrations, not by keeping this key secret.
import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** False when the app was built without backend settings; sign-in and the community show a setup notice. */
export const backendReady = !!(url && key)

/** The URL fragment the app was opened with, captured before Supabase consumes it (email links carry errors there). */
export const landingHash = typeof location === 'undefined' ? '' : location.hash

// detectSessionInUrl lets email links (confirm sign-up, reset password) sign the rider in when they land on the site.
export const supabase = createClient(url || 'http://backend-not-configured.invalid', key || 'missing-anon-key', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
})

/** Turns a Supabase/PostgREST error into a sentence a rider can act on. */
export function friendlyError(e: { message?: string; code?: string } | null | undefined, fallback = 'Something went wrong. Try again.') {
  if (!e) return fallback
  const m = e.message ?? ''
  if (/fetch|network|Failed to/i.test(m)) return 'Can’t reach BikerSpot right now. Check your connection and try again.'
  if (/Invalid login credentials/i.test(m)) return 'Wrong email or password.'
  if (/Email not confirmed/i.test(m)) return 'Confirm your email first — check your inbox for the link.'
  if (/already registered/i.test(m)) return 'An account with this email already exists. Sign in instead.'
  if (/Password should be/i.test(m)) return m
  if (/rate limit/i.test(m)) return 'Too many attempts. Wait a minute and try again.'
  if (e.code === '42501' || /row-level security/i.test(m)) return 'You don’t have permission to do that.'
  return fallback
}
