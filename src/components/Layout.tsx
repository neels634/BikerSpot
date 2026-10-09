import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Bell, Bike, ChevronDown, Home, ImageIcon, Loader2, LogOut, PenSquare, Search, Settings, Sparkles, Ticket, User, Users } from 'lucide-react'
import { Avatar, Modal, Toast, timeAgo } from './ui'
import { SidebarPromo } from './Scene'
import { useStore } from '../store'
import { Composer } from './Composer'
import { signOut, useAuth } from '../backend/auth'
import { useResolvedTheme } from '../theme'

const nav = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/community', label: 'Community', icon: Users },
  { to: '/explore', label: 'AI Ride Planner', icon: Sparkles },
  { to: '/book-rides', label: 'Book Rides', icon: Ticket },
  { to: '/bikes', label: 'Bikes', icon: Bike },
] as const
const nav2 = [
  { to: '/profile', label: 'Profile', icon: User },
  { to: '/settings', label: 'Settings', icon: Settings },
] as const

/** Bikes and Profile use the dark chrome from the design; everything else is light. */
const isDarkRoute = (p: string) => p === '/explore' || p === '/bikes' || p === '/profile' || p.startsWith('/u/') || p.startsWith('/book-rides')

export function Wordmark({ dark, size = 'md' }: { dark?: boolean; size?: 'md' | 'lg' | 'xl' }) {
  const t = size === 'xl' ? 'text-6xl' : size === 'lg' ? 'text-4xl' : 'text-[27px]'
  return (
    <span className="inline-flex flex-col leading-none">
      <span className={`font-extrabold tracking-tight ${t} ${dark ? 'text-white' : 'text-ink'}`}>
        Biker<span className="text-accent">Spot</span>
      </span>
    </span>
  )
}
export const Tagline = ({ dark, className = '' }: { dark?: boolean; className?: string }) => (
  <span className={`text-[8.5px] font-semibold tracking-[.3em] ${dark ? 'text-white/65' : 'text-ink/70'} ${className}`}>RIDE · EXPLORE · CONNECT</span>
)

export function ProtectedLayout() {
  const session = useStore((s) => s.session)
  const onboarded = useStore((s) => s.onboarded)
  const ready = useAuth((a) => a.ready)
  const loc = useLocation()
  const [compose, setCompose] = useState(false)
  const theme = useResolvedTheme()
  if (!ready) return <div className="grid min-h-full place-items-center bg-bg" role="status" aria-label="Loading"><Loader2 size={28} className="animate-spin text-accent" /></div>
  if (!session) return <Navigate to="/login" replace state={{ from: loc.pathname }} />
  // New riders create their profile first (once; they can skip it).
  if (!onboarded) return <Navigate to="/welcome" replace />
  // Dark chrome on the routes designed dark, and everywhere when the rider turns dark mode on.
  const dark = isDarkRoute(loc.pathname) || theme === 'dark'
  return (
    <div className={`min-h-full ${dark ? 'bg-night' : 'bg-bg'}`}>
      <div className="mx-auto flex min-h-full max-w-[1480px]">
        <Sidebar dark={dark} onCompose={() => setCompose(true)} />
        <div className="min-w-0 flex-1">
          <TopBar dark={dark} />
          <main id="main" className="px-4 pb-28 pt-4 sm:px-6 lg:pb-10">
            <Outlet context={{ openCompose: () => setCompose(true) }} />
          </main>
        </div>
      </div>
      <MobileNav onCompose={() => setCompose(true)} dark={dark} />
      {compose && (
        <Modal title="Create post" onClose={() => setCompose(false)}>
          <Composer onDone={() => setCompose(false)} />
        </Modal>
      )}
      <Toast />
    </div>
  )
}

function Sidebar({ dark, onCompose }: { dark: boolean; onCompose: () => void }) {
  const link = (isActive: boolean) =>
    `flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-[14px] font-semibold transition-colors ${
      dark ? (isActive ? 'bg-accent/30 text-white ring-1 ring-accent/50' : 'text-white/75 hover:bg-white/5 hover:text-white') : isActive ? 'bg-accent-soft text-ink' : 'text-ink/80 hover:bg-surface-2'
    }`
  return (
    <aside className={`no-scrollbar sticky top-0 hidden h-screen w-56 shrink-0 flex-col overflow-y-auto border-r lg:flex ${dark ? 'border-white/5 bg-gradient-to-b from-[#142238] via-[#0f1826] to-[#0b1019]' : 'border-line bg-surface'}`}>
      <div className="px-5 pb-5 pt-5">
        <Link to="/" aria-label="BikerSpot home" className="flex flex-col gap-1.5">
          <Wordmark dark={dark} />
          <Tagline dark={dark} />
        </Link>
      </div>
      <nav className="flex flex-col gap-1 px-3" aria-label="Primary">
        {nav.map(({ to, label, icon: Icon, ...r }) => (
          <NavLink key={to} to={to} end={'end' in r} className={({ isActive }) => link(isActive)}>
            <Icon size={19} strokeWidth={1.8} /> {label}
          </NavLink>
        ))}
        <div className={`my-2 border-t ${dark ? 'border-white/10' : 'border-line'}`} />
        {nav2.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} className={({ isActive }) => link(isActive)}>
            <Icon size={19} strokeWidth={1.8} /> {label}
          </NavLink>
        ))}
      </nav>
      <div className="px-3 pt-4">
        <button className={`btn w-full ${dark ? 'btn-primary' : 'btn-dark'}`} onClick={onCompose}><PenSquare size={16} /> Create post</button>
      </div>
      <div className="px-3 pb-4 pt-4"><SidebarPromo dark={dark} /></div>
    </aside>
  )
}

function TopBar({ dark }: { dark: boolean }) {
  const [q, setQ] = useState('')
  const [menu, setMenu] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const s = useStore()
  const unread = s.notices.filter((n) => !n.read).length
  useEffect(() => {
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setMenu(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])
  const first = s.profile.displayName.split(' ')[0]
  return (
    <header className={`sticky top-0 z-30 flex items-center gap-3 px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] sm:px-6 ${dark ? 'bg-night/90' : 'bg-bg/90'} backdrop-blur`}>
      <Link to="/" className="flex flex-col gap-1 lg:hidden" aria-label="BikerSpot home"><Wordmark dark={dark} /></Link>
      <form
        role="search"
        className="relative ml-auto w-full max-w-md lg:ml-0"
        onSubmit={(e) => { e.preventDefault(); if (q.trim()) navigate(`/search?q=${encodeURIComponent(q.trim())}`) }}
      >
        <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mute" />
        <input
          className={`input !pl-10 ${dark ? '!border-white/10 !bg-night-2 !text-white placeholder:!text-white/40' : '!bg-surface-2'}`}
          placeholder="Search for rides, places, bikes, routes…"
          aria-label="Global search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </form>
      <div className="ml-auto flex items-center gap-1 lg:ml-auto">
        <Link to="/notifications" className={`relative rounded-full p-2 ${dark ? 'text-white/80 hover:bg-white/10' : 'text-ink/70 hover:bg-surface-2'}`} aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}>
          <Bell size={20} />
          {unread > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#e5533d] ring-2 ring-white/0" />}
        </Link>
        <div className="relative" ref={ref}>
          <button className={`flex items-center gap-2 rounded-full py-1 pl-1 pr-2.5 ${dark ? 'text-white hover:bg-white/10' : 'hover:bg-surface-2'}`} aria-expanded={menu} aria-haspopup="menu" onClick={() => setMenu(!menu)}>
            <Avatar username={s.session!} size={30} />
            <span className="hidden text-sm font-semibold sm:block">{first}</span>
            <ChevronDown size={15} className="opacity-70" />
          </button>
          {menu && (
            <div role="menu" className="card absolute right-0 z-40 mt-2 w-52 overflow-hidden py-1 text-sm shadow-xl">
              {[
                { to: '/profile', label: 'My profile', icon: User },
                { to: '/poster', label: 'Poster studio', icon: ImageIcon },
                { to: '/notifications', label: 'Notifications', icon: Bell },
                { to: '/settings', label: 'Settings', icon: Settings },
              ].map(({ to, label, icon: Icon }) => (
                <Link key={to} to={to} role="menuitem" onClick={() => setMenu(false)} className="flex items-center gap-2.5 px-3.5 py-2 hover:bg-surface-2"><Icon size={15} className="text-mute" /> {label}</Link>
              ))}
              <button role="menuitem" className="flex w-full items-center gap-2.5 border-t border-line px-3.5 py-2 text-left text-bad hover:bg-surface-2" onClick={() => { void signOut(); navigate('/login') }}>
                <LogOut size={15} /> Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}

function MobileNav({ onCompose, dark }: { onCompose: () => void; dark: boolean }) {
  const items = [...nav, nav2[0]]
  const l = (n: (typeof items)[number]) => (
    <NavLink key={n.to} to={n.to} end={'end' in n} className={({ isActive }) => `flex flex-col items-center gap-0.5 px-1.5 py-2 text-[9px] font-semibold ${isActive ? 'text-accent' : dark ? 'text-white/60' : 'text-mute'}`}>
      <n.icon size={19} /> {n.label === 'Book Rides' ? 'Book' : n.label === 'AI Ride Planner' ? 'Planner' : n.label}
    </NavLink>
  )
  return (
    <nav aria-label="Primary" className={`fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden ${dark ? 'border-white/10 bg-night-2/95' : 'border-line bg-surface/95'}`}>
      {items.slice(0, 2).map(l)}
      <button onClick={onCompose} aria-label="Create post" className="-mt-5 grid h-12 w-12 place-items-center rounded-full bg-accent text-white shadow-lg shadow-accent/30"><PenSquare size={20} /></button>
      {items.slice(2).map(l)}
    </nav>
  )
}

export function NotificationsPage() {
  const s = useStore()
  const navigate = useNavigate()
  const icon: Record<string, string> = { like: '❤️', comment: '💬', invite: '✉️', achievement: '🏆', follow: '👤' }
  return (
    <div>
      <div className="mb-5 flex items-end justify-between">
        <h1 className="font-display text-3xl">Notifications</h1>
        <button className="btn btn-ghost" onClick={s.markAllRead}>Mark all read</button>
      </div>
      <div className="card divide-y divide-line overflow-hidden">
        {s.notices.length === 0 && <div className="p-8 text-center text-mute">You're all caught up.</div>}
        {s.notices.map((n) => (
          <button key={n.id} onClick={() => { s.markRead(n.id); navigate(n.link) }} className={`flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-surface-2 ${n.read ? 'opacity-70' : ''}`}>
            <span className="text-xl" aria-hidden>{icon[n.type] ?? '🔔'}</span>
            <span className="flex-1 text-sm">{n.text}</span>
            <span className="text-xs text-mute">{timeAgo(n.at)}</span>
            {!n.read && <span className="h-2 w-2 rounded-full bg-accent" aria-label="Unread" />}
          </button>
        ))}
      </div>
    </div>
  )
}
