// Notifications cache for the signed-in rider. Not persisted: it reloads on sign-in, every minute while the app
// is open, and when the app comes back to the foreground. (Supabase Realtime could push these later.)
import { create } from 'zustand'
import { useStore } from '../store'
import * as api from './api'
import type { AppNotification } from './map'

interface NotificationState {
  items: AppNotification[]
  status: 'idle' | 'loading' | 'ready' | 'error'
  load: () => Promise<void>
  markRead: (id: string) => void
  markAllRead: () => void
  remove: (id: string) => void
  reset: () => void
}

export const useNotifications = create<NotificationState>()((set, get) => ({
  items: [],
  status: 'idle',
  load: async () => {
    if (get().status === 'idle') set({ status: 'loading' })
    try {
      set({ items: await api.fetchNotifications(), status: 'ready' })
    } catch {
      set((s) => ({ status: s.items.length ? 'ready' : 'error' }))
    }
  },
  markRead: (id) => {
    if (get().items.find((n) => n.id === id)?.read !== false) return
    set((s) => ({ items: s.items.map((n) => (n.id === id ? { ...n, read: true } : n)) }))
    api.markRead([id]).catch(() => void get().load())
  },
  markAllRead: () => {
    const ids = get().items.filter((n) => !n.read).map((n) => n.id)
    set((s) => ({ items: s.items.map((n) => ({ ...n, read: true })) }))
    api.markRead(ids).catch(() => void get().load())
  },
  remove: (id) => {
    set((s) => ({ items: s.items.filter((n) => n.id !== id) }))
    api.removeNotification(id).catch(() => void get().load())
  },
  reset: () => set({ items: [], status: 'idle' }),
}))

export const useUnreadCount = () => {
  const server = useNotifications((s) => s.items.filter((n) => !n.read).length)
  const local = useStore((s) => s.notices.filter((n) => !n.read).length)
  return server + local
}

let lastUser: string | null = null
let timer: ReturnType<typeof setInterval> | null = null
const refresh = () => { if (useStore.getState().userId && document.visibilityState === 'visible') void useNotifications.getState().load() }

/** Starts loading notifications for whoever is signed in. Called once from the app shell. */
export function startNotifications() {
  if (timer) return
  timer = setInterval(refresh, 60_000)
  document.addEventListener('visibilitychange', refresh)
  const onUser = (userId: string | null) => {
    if (userId === lastUser) return
    lastUser = userId
    useNotifications.getState().reset()
    if (userId) void useNotifications.getState().load()
  }
  onUser(useStore.getState().userId)
  useStore.subscribe((s) => onUser(s.userId))
}
