import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { BadgeCheck, Bell, Loader2, RefreshCw, Trophy, X } from 'lucide-react'
import { Avatar, timeAgo } from '../components/ui'
import { useStore } from '../store'
import { describe } from './map'
import { useNotifications } from './store'

type Row = { id: string; text: string; link: string; at: number; read: boolean; icon: React.ReactNode; local: boolean }

export default function NotificationsPage() {
  const navigate = useNavigate()
  const n = useNotifications()
  const local = useStore((s) => s.notices)
  const markLocal = useStore((s) => s.markRead)
  const markAllLocal = useStore((s) => s.markAllRead)
  useEffect(() => { void useNotifications.getState().load() }, [])

  // Server notifications plus achievement notices, which are worked out on this device from the ride log.
  const rows: Row[] = [
    ...n.items.map((x) => ({
      ...describe(x), id: x.id, at: new Date(x.createdAt).getTime(), read: x.read, local: false,
      icon: x.actor ? <Avatar username={x.actor.username} name={x.actor.displayName} hue={x.actor.hue} src={x.actor.avatarUrl} size={36} />
        : <span className="grid h-9 w-9 place-items-center rounded-full bg-good-soft text-good-ink"><BadgeCheck size={18} /></span>,
    })),
    ...local.map((x) => ({ id: x.id, text: x.text, link: x.link, at: x.at, read: x.read, local: true, icon: <span className="grid h-9 w-9 place-items-center rounded-full bg-accent-soft text-accent-ink"><Trophy size={17} /></span> })),
  ].sort((a, b) => b.at - a.at)
  const unread = rows.some((r) => !r.read)

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-5 flex items-end justify-between gap-3">
        <h1 className="font-display text-3xl">Notifications</h1>
        <div className="flex gap-2">
          <button className="btn btn-ghost !px-3" aria-label="Refresh" onClick={() => void n.load()}><RefreshCw size={15} /></button>
          <button className="btn btn-ghost" disabled={!unread} onClick={() => { n.markAllRead(); markAllLocal() }}>Mark all read</button>
        </div>
      </div>
      <div className="card divide-y divide-line overflow-hidden">
        {n.status === 'loading' && rows.length === 0 && <div className="grid place-items-center p-10" role="status" aria-label="Loading"><Loader2 size={22} className="animate-spin text-accent" /></div>}
        {n.status === 'error' && rows.length === 0 && <div className="p-8 text-center text-sm text-mute">Couldn’t load notifications. <button className="font-semibold underline" onClick={() => void n.load()}>Try again</button></div>}
        {n.status !== 'loading' && n.status !== 'error' && rows.length === 0 && (
          <div className="grid place-items-center gap-1 p-10 text-center">
            <Bell size={36} className="mb-1 text-ink/25" />
            <div className="font-bold">You’re all caught up</div>
            <p className="max-w-xs text-sm text-mute">Likes, replies, new followers, join requests and bookings on your rides show up here.</p>
          </div>
        )}
        {rows.map((r) => (
          <div key={r.id} className={`group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-2 ${r.read ? '' : 'bg-accent-soft/40'}`}>
            <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => { if (r.local) markLocal(r.id); else n.markRead(r.id); navigate(r.link) }}>
              {r.icon}
              <span className="min-w-0 flex-1">
                <span className={`block text-sm ${r.read ? 'text-ink/80' : 'font-semibold'}`}>{r.text}</span>
                <span className="text-xs text-mute">{timeAgo(r.at)}</span>
              </span>
              {!r.read && <span className="h-2 w-2 shrink-0 rounded-full bg-accent" aria-label="Unread" />}
            </button>
            {!r.local && <button className="rounded-full p-1.5 text-mute opacity-60 hover:bg-surface hover:text-ink group-hover:opacity-100" aria-label="Remove notification" onClick={() => n.remove(r.id)}><X size={14} /></button>}
          </div>
        ))}
      </div>
    </div>
  )
}
