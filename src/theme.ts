// Appearance (light / dark) for this device. Kept out of the core store on purpose: the core store is wiped when a
// different rider signs in and by "Clear device data", but a display preference belongs to the device.
// No Supabase imports here, so tests can load it.
import { useEffect } from 'react'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type ThemeMode = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'

/** Must match the key read by the inline script in index.html (prevents a light flash before React loads). */
export const THEME_STORAGE_KEY = 'bikerspot-theme-v1'
export const THEME_COLOR: Record<ResolvedTheme, string> = { light: '#f6f3ee', dark: '#0f1217' }

export const normalizeMode = (m: unknown): ThemeMode => (m === 'dark' || m === 'system' ? m : 'light')
export const resolveTheme = (mode: ThemeMode, systemPrefersDark: boolean): ResolvedTheme =>
  mode === 'system' ? (systemPrefersDark ? 'dark' : 'light') : mode

interface ThemeState {
  mode: ThemeMode
  setMode: (m: ThemeMode) => void
}

export const useTheme = create<ThemeState>()(
  persist(
    (set) => ({
      mode: 'light',
      setMode: (m) => set({ mode: normalizeMode(m) }),
    }),
    { name: THEME_STORAGE_KEY, version: 1, merge: (saved, cur) => ({ ...cur, mode: normalizeMode((saved as Partial<ThemeState> | undefined)?.mode) }) },
  ),
)

const darkQuery = () => (typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null)
export const systemPrefersDark = () => !!darkQuery()?.matches

/** Writes the resolved theme to <html data-theme>, the browser colour scheme and the mobile status-bar colour. */
export function applyTheme(resolved: ResolvedTheme) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.dataset.theme = resolved
  root.style.colorScheme = resolved
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[resolved])
}

/** The theme actually shown right now (follows the device when mode is 'system'). */
export function useResolvedTheme(): ResolvedTheme {
  const mode = useTheme((s) => s.mode)
  return resolveTheme(mode, systemPrefersDark())
}

/** Mount once (in App): keeps <html data-theme> in sync with the setting and, in 'system' mode, with the device. */
export function useApplyTheme() {
  const mode = useTheme((s) => s.mode)
  useEffect(() => {
    applyTheme(resolveTheme(mode, systemPrefersDark()))
    if (mode !== 'system') return
    const q = darkQuery()
    if (!q) return
    const onChange = () => applyTheme(resolveTheme('system', q.matches))
    q.addEventListener('change', onChange)
    return () => q.removeEventListener('change', onChange)
  }, [mode])
}
