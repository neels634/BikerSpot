import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Bike as BikeIcon, Camera, Loader2, Castle, Compass, Eye, Flag, Flame, Gauge, ImageIcon, Link2, Lock, MapPin, Mountain, Pencil, Plus, Route as RouteIcon, Star, Trash2, Users, Waves, Wrench, X, Zap } from 'lucide-react'
import { BikeCard, RouteCard } from '../components/cards'
import { BikeArt, Scene } from '../components/Scene'
import { Avatar, Empty, Field, Hero, Modal, Stat, Tabs, VerificationTag, fmtDate, fmtHours } from '../components/ui'
import { LogRide } from './Explore'
import { achievements, bikeById, bikeName, bikes } from '../data/bikes'
import { destById, routeById, routes } from '../data/destinations'
import type { Achievement, Ride } from '../data/types'
import { destPhoto } from '../data/photos'
import { deriveBadges, deriveStats, useStore, type GarageEntry, type Highlight } from '../store'
import { saveProfile } from '../backend/auth'
import { addBike, addBikePhotos, addPhoto, makeBikeCover, removeBike, removeBikePhoto, removeHighlight, removePhoto, saveHighlight, setVisibility } from '../showcase/actions'
import { PhotoViewer } from '../media/PhotoViewer'
import { BIKE_PHOTO_LIMIT } from '../media/paths'
import { toJpeg } from '../showcase/image'
import { PhotoButtons } from '../media/PhotoButtons'
import { fetchShowcase, type Showcase } from '../showcase/api'
import { ridingSinceLabel } from '../profile/fields'
import { ProfileForm, useMyDetails } from '../profile/ProfileForm'
import * as api from '../community/api'
import { useFeed } from '../community/hooks'
import { useCommunity } from '../community/store'
import { EmptyFeed, FeedList } from '../community/ui'
import type { RiderProfile as Rider } from '../community/types'
import { deleteRide, fetchRides } from '../rides/api'

/** Post/follower counts for a rider, refreshed when the rider or their follow state changes. */
function useRiderStats(userId: string | null, refreshKey: unknown = null) {
  const [stats, setStats] = useState<{ posts: number; followers: number; following: number } | null>(null)
  const version = useCommunity((s) => s.feedVersion)
  useEffect(() => {
    if (!userId) return
    let live = true
    api.fetchRiderStats(userId).then((x) => live && setStats(x), () => live && setStats(null))
    return () => { live = false }
  }, [userId, version, refreshKey])
  return stats
}

const tabs = [
  { id: 'overview', label: 'Overview' },
  { id: 'garage', label: 'My Bike' },
  { id: 'rides', label: 'My Rides' },
  { id: 'stats', label: 'Stats' },
  { id: 'badges', label: 'Achievements' },
  { id: 'saved', label: 'Saved' },
  { id: 'photos', label: 'Photos' },
  { id: 'settings', label: 'Settings' },
] as const
type TabId = (typeof tabs)[number]['id']

const icons: Record<Achievement['icon'], React.ReactNode> = {
  flag: <Flag size={22} />, road: <RouteIcon size={22} />, compass: <Compass size={22} />, mountain: <Mountain size={22} />, waves: <Waves size={22} />, castle: <Castle size={22} />, flame: <Flame size={22} />,
}

const PILL: Record<string, string> = {
  Explorer: 'border-[#d9a566] text-[#f0c27e]',
  Regular: 'border-[#3fae7a] text-[#6fd6a3]',
  '100 km Milestone': 'border-[#4a90d9] text-[#7fb8f0]',
  '500 km Club': 'border-[#4a90d9] text-[#7fb8f0]',
  'First Ride': 'border-[#b06bd9] text-[#d4a0f0]',
}

export default function ProfilePage({ publicView = false }: { publicView?: boolean }) {
  const s = useStore()
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as TabId) || 'overview'
  const [edit, setEdit] = useState(false)
  const [log, setLog] = useState(false)
  const unlocked = achievements.filter((a) => deriveBadges(s.rides).unlocked.includes(a.id)).slice(-4)
  const visibleTabs = publicView ? tabs.filter((t) => !['saved', 'settings'].includes(t.id) && (t.id !== 'garage' || s.profile.visibility === 'public')) : tabs
  const hidden = publicView && s.profile.visibility === 'private'
  const go = (t: TabId) => setParams({ tab: t }, { replace: true })
  const followingCount = useCommunity((c) => Object.keys(c.following).length)
  const stats = useRiderStats(s.userId, followingCount)

  return (
    <div className="space-y-4">
      {publicView && (
        <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-night-2 p-3 text-sm text-white/80"><Eye size={15} /> Public view — this is what other riders see ({s.profile.visibility}). <Link to="/profile" className="ml-auto font-semibold text-accent-2 hover:underline">Back to edit</Link></div>
      )}
      <Scene slot="hero-sunset" tone="sunset" milestone shade="none" className="h-72 rounded-2xl sm:h-64">
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-black/70 via-black/30 to-transparent" />
        <div className="flex h-full flex-wrap items-end gap-5 p-5 text-white sm:p-7">
          <div className="relative">
            <div className="rounded-full border-4 border-white/90"><Avatar username={s.session!} size={104} /></div>
            {!publicView && <button className="absolute bottom-0 right-0 grid h-8 w-8 place-items-center rounded-full bg-night text-white ring-2 ring-white" aria-label="Change profile photo" onClick={() => setEdit(true)}><Camera size={14} /></button>}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="flex items-center gap-2 text-3xl font-extrabold leading-tight">{s.profile.displayName}</h1>
            <div className="flex flex-wrap items-center gap-x-3 text-sm text-white/90"><span>@{s.session}</span>{s.profile.location && <span className="flex items-center gap-1"><MapPin size={13} /> {s.profile.location}</span>}<span className="tag bg-white/15">{s.profile.visibility === 'public' ? <Eye size={11} /> : <Lock size={11} />} {s.profile.visibility}</span></div>
            {s.profile.bio && <p className="mt-1.5 max-w-md text-sm text-white/90">{s.profile.bio}</p>}
            <div className="mt-3 flex gap-6 text-sm">
              <span><strong className="block text-lg leading-none">{stats?.posts ?? '–'}</strong><span className="text-white/70">Posts</span></span>
              <span><strong className="block text-lg leading-none">{stats?.followers ?? '–'}</strong><span className="text-white/70">Followers</span></span>
              <span><strong className="block text-lg leading-none">{stats?.following ?? '–'}</strong><span className="text-white/70">Following</span></span>
            </div>
          </div>
          <div className="flex w-full flex-col items-start gap-3 sm:w-auto sm:items-end">
            {!publicView && (
              <div className="flex gap-2">
                <button className="btn !border !border-white/40 !bg-black/25 text-white backdrop-blur hover:!bg-black/40" onClick={() => setEdit(true)}><Pencil size={14} /> Edit Profile</button>
                <Link to={`/u/${s.session}`} className="btn !border !border-white/40 !bg-black/25 text-white backdrop-blur hover:!bg-black/40"><Link2 size={14} /> Public page</Link>
              </div>
            )}
            <div className="flex flex-wrap gap-2 sm:justify-end">
              {unlocked.map((a) => <span key={a.id} className={`rounded-full border bg-black/40 px-3 py-1 text-xs font-semibold backdrop-blur ${PILL[a.name] ?? 'border-white/40 text-white'}`}>{a.name}</span>)}
            </div>
          </div>
        </div>
      </Scene>

      <div className="card overflow-hidden !border-transparent !bg-surface">
        {hidden ? (
          <div className="p-5"><Empty title="This profile is private" hint="The rider has chosen not to share their rides, badges or photos." /></div>
        ) : (
          <>
            <div className="px-3 sm:px-5"><Tabs<TabId> flush value={tab} onChange={go} tabs={visibleTabs.map((t) => ({ id: t.id, label: t.label }))} /></div>
            <div className="bg-bg p-3 sm:p-5">
              {tab === 'overview' && <Overview go={go} onLog={() => setLog(true)} onEdit={() => setEdit(true)} publicView={publicView} />}
              {tab === 'garage' && <Garage publicView={publicView} />}
              {tab === 'rides' && <Rides onLog={() => setLog(true)} publicView={publicView} />}
              {tab === 'stats' && <StatsTab />}
              {tab === 'badges' && <Badges />}
              {tab === 'saved' && <Saved />}
              {tab === 'photos' && <Photos publicView={publicView} />}
              {tab === 'settings' && <SettingsTab onEdit={() => setEdit(true)} />}
            </div>
          </>
        )}
      </div>
      {edit && <EditProfile onClose={() => setEdit(false)} />}
      {log && <LogRide onClose={() => setLog(false)} />}
    </div>
  )
}

const Panel = ({ title, right, children, className = '' }: { title: string; right?: React.ReactNode; children: React.ReactNode; className?: string }) => (
  <section className={`card p-4 ${className}`}>
    <div className="mb-3 flex items-center justify-between"><h2 className="text-[15px] font-extrabold">{title}</h2>{right}</div>
    {children}
  </section>
)
const LinkBtn = ({ onClick, children }: { onClick: () => void; children: React.ReactNode }) => (
  <button onClick={onClick} className="flex items-center gap-1 text-xs font-semibold text-mute hover:text-ink">{children}</button>
)

function Overview({ go, onLog, onEdit, publicView }: { go: (t: TabId) => void; onLog: () => void; onEdit: () => void; publicView: boolean }) {
  const s = useStore()
  const [period, setPeriod] = useState<'year' | 'all'>('year')
  const [editHl, setEditHl] = useState<Highlight['kind'] | null>(null)
  const year = new Date().getFullYear()
  const scoped = period === 'year' ? s.rides.filter((r) => new Date(r.date).getFullYear() === year) : s.rides
  const st = deriveStats(scoped)
  const bike = s.garage.find((g) => g.status === 'owned')
  const b = bike ? bikeById(bike.bikeId) : undefined
  const recent = [...s.rides].filter((r) => !publicView || r.visibility === 'public').sort((a, c) => c.date.localeCompare(a.date)).slice(0, 3)
  const mods = (bike?.mods ?? '').split(',').map((m) => m.trim()).filter(Boolean)

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="My Bike" right={!publicView && b && <LinkBtn onClick={() => go('garage')}><Pencil size={12} /> Edit</LinkBtn>}>
          {b ? (
            <>
              {bike && shownPhotos(bike).length ? (
                <OverviewBikePhotos g={bike} editable={!publicView} fallback={<BikeArt hue={b.hue} bikeId={b.id} className="h-40 rounded-lg" />} />
              ) : (
                <div className="grid grid-cols-[1fr_62px] gap-2">
                  <BikeArt hue={b.hue} bikeId={b.id} className="h-40 rounded-lg" />
                  <div className="flex flex-col gap-2">{[0, 1, 2].map((i) => <BikeArt key={i} hue={(b.hue + i * 40) % 360} bikeId={i === 0 ? b.id : undefined} className="h-[48px] rounded-md" />)}</div>
                </div>
              )}
              <div className="mt-3 text-[15px] font-extrabold">{b.brand} {b.model}</div>
              <div className="text-xs text-mute">{b.category} · {b.cc ? `${b.cc} cc` : 'Electric'}</div>
              <div className="mt-2 flex gap-4 text-xs text-mute"><span className="flex items-center gap-1"><Gauge size={13} /> {b.cc ? `${b.cc} cc` : '—'}</span><span className="flex items-center gap-1"><Zap size={13} /> {b.bhp ? `${b.bhp} hp` : '—'}</span><span className="flex items-center gap-1"><BikeIcon size={13} /> {b.category}</span></div>
              {!publicView && <button className="btn btn-primary mt-3 w-full" onClick={() => go('garage')}>Edit Bike Details</button>}
            </>
          ) : <Empty title="No bike in your garage" hint="Add the motorcycle you ride." action={!publicView ? <button className="btn btn-primary" onClick={() => go('garage')}>Add a bike</button> : undefined} />}
        </Panel>

        <Panel title="Ride Stats" right={<select className="input !h-8 !w-auto !py-0 !text-xs" aria-label="Period" value={period} onChange={(e) => setPeriod(e.target.value as 'year' | 'all')}><option value="year">This Year</option><option value="all">All Time</option></select>}>
          <div className="grid grid-cols-2 gap-2.5">
            <Stat label="Total Kilometers" value={Math.round(st.totalKm).toLocaleString('en-IN')} />
            <Stat label="Total Rides" value={st.count} />
            <Stat label="Places Explored" value={st.destinations} />
            <Stat label="Longest Ride" value={st.longest ? `${st.longest.km} km` : '—'} />
          </div>
          <blockquote className="mt-3 rounded-lg bg-surface-2 px-4 py-3 text-sm italic text-ink/80">“Not just kilometers, but memories.”</blockquote>
          <p className="mt-2 text-[11px] text-mute">Calculated from your completed ride records.</p>
        </Panel>

        <Panel title="About Me" right={!publicView && <LinkBtn onClick={onEdit}><Pencil size={12} /> Edit</LinkBtn>}>
          <AboutDetails
            d={s.profile}
            empty={publicView ? <p className="text-sm text-mute">No details shared yet.</p> : (
              <div className="text-sm text-mute">
                <p>Add when you started riding, your riding style, bike, interests and a few words about yourself.</p>
                <button className="btn btn-primary mt-3" onClick={onEdit}><Pencil size={14} /> Complete your profile</button>
              </div>
            )}
          />
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Panel title="My Rides" right={<LinkBtn onClick={() => go('rides')}>View All →</LinkBtn>}>
          {recent.length === 0 ? <Empty title="No rides yet" hint="Log your first ride to start your history." action={!publicView ? <button className="btn btn-primary" onClick={onLog}><Plus size={14} /> Log a ride</button> : undefined} /> : (
            <div className="grid gap-3 sm:grid-cols-3">
              {recent.map((r) => {
                const route = r.routeId ? routeById(r.routeId) : undefined
                return (
                  <article key={r.id} className="overflow-hidden rounded-xl border border-line bg-surface">
                    <Hero hue={route ? destById(route.to)!.hue : 30} photo={route ? destPhoto(route.to) : undefined} className="h-28" />
                    <div className="p-2.5"><div className="truncate text-[13px] font-bold">{r.title}</div><div className="text-[11px] text-mute">{fmtDate(r.date)}</div>
                      <div className="mt-1.5 flex items-center justify-between text-[11px] text-mute"><span>{r.km} km</span><span className="tag bg-surface-2">{route?.categories[0] ?? 'Ride'}</span></div></div>
                  </article>
                )
              })}
            </div>
          )}
        </Panel>

        <Panel title="Ride Highlights">
          <ul className="space-y-3">
            {(['best', 'worst', 'dream'] as const).map((k) => {
              const h = s.profile.highlights.find((x) => x.kind === k)
              const route = h?.rideId ? s.rides.find((r) => r.id === h.rideId) : undefined
              return (
                <li key={k}>
                  <button disabled={publicView} onClick={() => setEditHl(k)} className="flex w-full items-center gap-3 rounded-lg p-1 text-left hover:bg-surface-2 disabled:cursor-default disabled:hover:bg-transparent">
                    <Hero hue={k === 'best' ? 30 : k === 'worst' ? 215 : 280} className="h-12 w-14 shrink-0 rounded-lg" />
                    <span className="min-w-0 flex-1">
                      <span className={`block text-[10px] font-bold uppercase tracking-wider ${hlMeta[k].tone}`}>{hlMeta[k].label}</span>
                      {h ? <><span className="block truncate text-[13px] font-bold">{h.title}</span><span className="block truncate text-[11px] text-mute">{route ? `${route.km} km · ` : ''}{h.description}</span></> : <span className="text-xs text-mute">{publicView ? 'Not shared' : 'Tap to add'}</span>}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Bike Modifications" right={!publicView && <LinkBtn onClick={() => go('garage')}><Pencil size={12} /> Edit</LinkBtn>}>
          {mods.length === 0 ? <p className="text-sm text-mute">No modifications listed.</p> : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {mods.map((m) => (
                <div key={m} className="overflow-hidden rounded-lg border border-line bg-surface text-center">
                  <div className="grid h-14 place-items-center bg-night text-accent-2"><Wrench size={20} /></div>
                  <div className="truncate px-1 py-1.5 text-[11px] font-semibold">{m}</div>
                </div>
              ))}
              {!publicView && <button onClick={() => go('garage')} className="grid place-items-center rounded-lg border border-dashed border-line text-xs text-mute hover:bg-surface-2"><Plus size={16} />Add</button>}
            </div>
          )}
        </Panel>
        <Panel title="Recent Photos" right={<LinkBtn onClick={() => go('photos')}>View All →</LinkBtn>}>
          {s.profile.photos.length === 0 ? (
            <p className="text-sm text-mute">{publicView ? 'No photos shared yet.' : 'No photos yet.'}</p>
          ) : (
            <div className="grid grid-cols-4 gap-2">{s.profile.photos.slice(0, 4).map((p) => <img key={p.id} src={p.src} alt="Ride" className="aspect-square rounded-lg object-cover" />)}</div>
          )}
          {s.profile.photos.length === 0 && !publicView && <button className="btn btn-ghost mt-3" onClick={() => go('photos')}><Camera size={14} /> Add photos</button>}
        </Panel>
      </div>
      {editHl && <HighlightModal kind={editHl} onClose={() => setEditHl(null)} />}
    </div>
  )
}

function Saved() {
  const s = useStore()
  const sr = routes.filter((r) => s.savedRoutes.includes(r.id))
  const sb = bikes.filter((b) => s.favBikes.includes(b.id))
  return (
    <div className="space-y-6">
      <section><h2 className="mb-3 text-base font-extrabold">Saved routes</h2>{sr.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{sr.map((r) => <RouteCard key={r.id} route={r} compactCard />)}</div> : <Empty title="No saved routes" hint="Tap the bookmark on any route." action={<Link to="/explore" className="btn btn-primary">Find routes</Link>} />}</section>
      <section><h2 className="mb-3 text-base font-extrabold">Bike wishlist</h2>{sb.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{sb.map((b) => <BikeCard key={b.id} bike={b} />)}</div> : <Empty title="Wishlist is empty" action={<Link to="/bikes" className="btn btn-primary">Browse bikes</Link>} />}</section>
    </div>
  )
}

function SettingsTab({ onEdit }: { onEdit: () => void }) {
  const s = useStore()
  return (
    <div className="max-w-xl space-y-3">
      <div className="card flex items-center justify-between p-4"><div><div className="font-bold">Profile details</div><div className="text-xs text-mute">Photo, name, bio, location, riding details and About me</div></div><button className="btn btn-ghost" onClick={onEdit}><Pencil size={14} /> Edit</button></div>
      <div className="card p-4">
        <div className="font-bold">Profile visibility</div>
        <div className="mb-3 text-xs text-mute">Who can see your garage, ride highlights and photos. Each ride has its own visibility when you log it.</div>
        <select className="input" aria-label="Profile visibility" value={s.profile.visibility} onChange={(e) => void setVisibility(e.target.value as 'public').then((err) => err && s.say(err))}><option value="public">Public</option><option value="followers">Followers only</option><option value="private">Private</option></select>
      </div>
    </div>
  )
}

function Rides({ onLog, publicView }: { onLog: () => void; publicView: boolean }) {
  const s = useStore()
  const list = [...s.rides].filter((r) => !publicView || r.visibility === 'public').sort((a, b) => b.date.localeCompare(a.date))
  return (
    <div>
      {!publicView && <div className="mb-4 flex justify-end"><button className="btn btn-primary" onClick={onLog}><Plus size={15} /> Log a ride</button></div>}
      {list.length === 0 ? <Empty title="No rides recorded" hint="Log your first ride to start your history, statistics and passport." /> : (
        <div className="space-y-3">
          {list.map((r) => {
            const route = r.routeId ? routeById(r.routeId) : undefined
            return (
              <article key={r.id} className="card flex flex-wrap items-center gap-4 p-4">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{r.title}</div>
                  <div className="text-xs text-mute">{fmtDate(r.date)} · {route ? <Link to={`/explore/${route.id}`} className="hover:text-accent hover:underline">{route.name}</Link> : 'Custom route'}{r.bikeId && ` · ${bikeName(r.bikeId)}`}</div>
                  <div className="mt-2 flex flex-wrap items-center gap-2"><VerificationTag level={r.verification} /><span className="tag bg-surface-2 text-mute">{r.completed ? 'Completed' : 'Incomplete'}</span>{!publicView && <span className="tag bg-surface-2 text-mute">{r.visibility === 'private' ? <Lock size={10} /> : <Eye size={10} />} {r.visibility}</span>}</div>
                </div>
                <div className="text-right"><div className="font-display text-2xl font-extrabold leading-none">{r.km} km</div><div className="text-xs text-mute">{r.hours ? fmtHours(r.hours) : 'duration n/a'}</div></div>
                {!publicView && (
                  <div className="flex gap-1">
                    <Link to={`/poster?ride=${r.id}`} className="rounded-full p-2 text-mute hover:bg-surface-2 hover:text-ink" aria-label="Make poster" title="Make poster"><ImageIcon size={17} /></Link>
                    <button className="rounded-full p-2 text-mute hover:bg-surface-2 hover:text-bad" aria-label="Delete ride" title="Delete ride" onClick={() => { if (confirm('Delete this ride? Stats and badges will be recalculated.')) deleteRide(r.id).then(() => s.removeRide(r.id), (e: Error) => s.say(e.message)) }}><Trash2 size={17} /></button>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}

function Badges() {
  const rides = useStore((s) => s.rides)
  const { unlocked, progress } = deriveBadges(rides)
  const [open, setOpen] = useState<Achievement | null>(null)
  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {achievements.map((a) => {
          const on = unlocked.includes(a.id)
          const p = Math.min(progress(a), a.target)
          return (
            <button key={a.id} onClick={() => setOpen(a)} className={`card flex items-center gap-4 p-4 text-left transition-colors hover:border-accent/50 ${on ? '' : 'opacity-70'}`}>
              <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-full ${on ? 'bg-accent text-white' : 'bg-surface-2 text-mute'}`}>{icons[a.icon]}</span>
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{a.name}</div>
                <div className="text-xs text-mute">{on ? 'Unlocked' : `${Math.round(p).toLocaleString('en-IN')} / ${a.target.toLocaleString('en-IN')}${a.kind === 'distance' ? ' km' : ''}`}</div>
                {!on && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full bg-accent" style={{ width: `${(p / a.target) * 100}%` }} /></div>}
              </div>
            </button>
          )
        })}
      </div>
      <p className="mt-4 text-xs text-mute">Tip: <Link to="/explore" className="text-accent hover:underline">Bike Passport stamps</Link> are earned separately by reaching destinations.</p>
      {open && (
        <Modal title={open.name} onClose={() => setOpen(null)}>
          <p className="mb-3 text-sm text-mute">{open.description}</p>
          <div className="rounded-xl bg-surface-2 p-3 text-xs"><div className="mb-1 font-semibold text-ink">Criteria (v1)</div>{open.rule}</div>
          <div className="mt-3 text-sm font-semibold">{unlocked.includes(open.id) ? '🏆 Unlocked' : `Progress: ${Math.round(Math.min(progress(open), open.target))} / ${open.target}`}</div>
        </Modal>
      )}
    </div>
  )
}

function StatsTab() {
  const rides = useStore((s) => s.rides)
  const st = deriveStats(rides)
  const months: { key: string; label: string; km: number }[] = []
  const d = new Date()
  for (let i = 5; i >= 0; i--) {
    const m = new Date(d.getFullYear(), d.getMonth() - i, 1)
    const key = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`
    months.push({ key, label: m.toLocaleDateString('en-IN', { month: 'short' }), km: st.byMonth[key] ?? 0 })
  }
  const max = Math.max(1, ...months.map((m) => m.km))
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total distance" value={`${Math.round(st.totalKm).toLocaleString('en-IN')} km`} />
        <Stat label="Ride count" value={st.count} />
        <Stat label="Average ride" value={`${Math.round(st.avgKm)} km`} />
        <Stat label="Longest ride" value={st.longest ? `${st.longest.km} km` : '—'} />
      </div>
      <section className="card p-5">
        <h2 className="mb-4 font-display text-2xl font-bold">Distance by month</h2>
        <div className="flex h-44 items-end gap-3" role="img" aria-label="Bar chart of kilometres ridden per month for the last six months">
          {months.map((m) => (
            <div key={m.key} className="flex flex-1 flex-col items-center justify-end gap-1.5">
              <div className="text-xs tabular-nums text-mute">{m.km ? Math.round(m.km) : ''}</div>
              <div className="w-full rounded-t-lg bg-accent transition-all" style={{ height: `${(m.km / max) * 100}%`, minHeight: m.km ? 4 : 2, opacity: m.km ? 1 : 0.2 }} />
              <div className="text-xs text-mute">{m.label}</div>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs text-mute">Statistics are calculated from completed, non-deleted ride records. Deleting a ride updates these numbers immediately.</p>
      </section>
    </div>
  )
}

const hlMeta = { best: { label: 'Best ride', tone: 'text-good' }, worst: { label: 'Worst ride', tone: 'text-bad' }, dream: { label: 'Dream ride', tone: 'text-accent-2' } } as const

function HighlightModal({ kind, onClose }: { kind: Highlight['kind']; onClose: () => void }) {
  const s = useStore()
  const cur = s.profile.highlights.find((h) => h.kind === kind)
  const [title, setTitle] = useState(cur?.title ?? '')
  const [description, setDescription] = useState(cur?.description ?? '')
  const [location, setLocation] = useState(cur?.location ?? '')
  const [rideId, setRideId] = useState(cur?.rideId ?? '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const act = async (fn: () => Promise<string | null>) => {
    setBusy(true)
    setErr('')
    const failed = await fn()
    setBusy(false)
    if (failed) setErr(failed)
    else onClose()
  }
  return (
    <Modal title={`${hlMeta[kind].label}`} onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!title.trim()) return setErr('Give it a title.'); void act(() => saveHighlight({ kind, title, description, location: location || undefined, rideId: rideId || undefined })) }}>
        <Field label="Title"><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} /></Field>
        <Field label="Description"><textarea className="input" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} /></Field>
        <Field label="Location"><input className="input" value={location} onChange={(e) => setLocation(e.target.value)} maxLength={60} /></Field>
        {kind !== 'dream' && <Field label="Linked ride"><select className="input" value={rideId} onChange={(e) => setRideId(e.target.value)}><option value="">None</option>{s.rides.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}</select></Field>}
        {err && <div role="alert" className="text-sm text-bad">{err}</div>}
        <div className="flex justify-between">
          {cur ? <button type="button" className="btn btn-danger" disabled={busy} onClick={() => void act(() => removeHighlight(kind))}>Remove</button> : <span />}
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  )
}

function Photos({ publicView }: { publicView: boolean }) {
  const photos = useStore((s) => s.profile.photos)
  const ref = useRef<HTMLInputElement>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const onFile = async (f: File | undefined) => {
    if (!f) return
    setBusy(true)
    setErr('')
    const failed = await addPhoto(f)
    setBusy(false)
    if (failed) setErr(failed)
  }
  return (
    <div>
      {!publicView && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-mute">Photos are resized and their location data removed before upload. Who sees them follows your profile visibility.</p>
          <button className="btn btn-primary" disabled={busy} onClick={() => ref.current?.click()}>{busy ? <><Loader2 size={15} className="animate-spin" /> Uploading…</> : <><Camera size={15} /> Add photo</>}</button>
          <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" aria-label="Add a ride photo" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = '' }} />
        </div>
      )}
      {err && <div role="alert" className="mb-3 text-sm text-bad">{err}</div>}
      <PhotoGrid photos={photos} onDelete={publicView ? undefined : (id) => { if (confirm('Delete this photo?')) void removePhoto(id).then((e) => e && setErr(e)) }} />
    </div>
  )
}

function PhotoGrid({ photos, onDelete }: { photos: { id: string; src: string; caption?: string }[]; onDelete?: (id: string) => void }) {
  if (photos.length === 0) return <Empty title="No photos yet" hint={onDelete ? 'Add ride photos to build your gallery.' : 'No photos shared yet.'} />
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {photos.map((p) => (
        <div key={p.id} className="group relative aspect-square overflow-hidden rounded-xl border border-line bg-surface-2">
          <img src={p.src} alt={p.caption || 'Ride photo'} loading="lazy" className="h-full w-full object-cover" />
          {onDelete && <button className="absolute right-2 top-2 rounded-full bg-black/60 p-1.5 text-white opacity-80 hover:opacity-100 sm:opacity-0 sm:group-hover:opacity-100" aria-label="Delete photo" onClick={() => onDelete(p.id)}><Trash2 size={14} /></button>}
        </div>
      ))}
    </div>
  )
}

function Garage({ publicView }: { publicView: boolean }) {
  const s = useStore()
  const [add, setAdd] = useState(false)
  const label = { owned: 'Owned', ridden: 'Ridden', dream: 'Dream bike' } as const
  return (
    <div>
      {!publicView && <div className="mb-4 flex justify-end"><button className="btn btn-primary" onClick={() => setAdd(true)}><Plus size={15} /> Add motorcycle</button></div>}
      {s.garage.length === 0 ? <Empty title="Your garage is empty" hint="Add the bikes you own, have ridden, or dream of." /> : (
        <div className="grid gap-4 sm:grid-cols-2">
          {s.garage.map((g) => <GarageCard key={g.id} g={g} label={label[g.status]} editable={!publicView} />)}
        </div>
      )}
      {add && <AddGarage onClose={() => setAdd(false)} />}
    </div>
  )
}

/** The bike's photos that have a working signed link, cover first. */
const shownPhotos = (g: GarageEntry) => (g.photos ?? []).filter((p): p is { path: string; src: string } => !!p.src)
const bikeTitle = (g: GarageEntry) => {
  const b = bikeById(g.bikeId)
  return `${b ? `${b.brand} ${b.model}` : 'Bike'}${g.nickname ? ` “${g.nickname}”` : ''}`
}

/** A rider's own bike photo, or the fallback artwork when its signed link has expired or fails to load. */
function BikePhoto({ src, alt, className, fallback }: { src?: string; alt: string; className: string; fallback: React.ReactNode }) {
  const [broken, setBroken] = useState(false)
  useEffect(() => setBroken(false), [src])
  if (!src || broken) return <>{fallback}</>
  return <img src={src} alt={alt} loading="lazy" onError={() => setBroken(true)} className={`object-cover ${className}`} />
}

/** Opens a bike's photos full size. The owner also gets "Make cover" and "Delete photo". */
function useBikeViewer(g: GarageEntry, editable: boolean) {
  const say = useStore((s) => s.say)
  const [index, setIndex] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const photos = shownPhotos(g)
  const current = index === null ? undefined : photos[Math.min(index, photos.length - 1)]
  const act = async (fn: () => Promise<string | null>, after: (n: number) => number | null) => {
    setBusy(true)
    const failed = await fn()
    setBusy(false)
    if (failed) return say(failed)
    setIndex(after(photos.length))
  }
  const viewer = index !== null && current ? (
    <PhotoViewer
      urls={photos.map((p) => p.src)}
      index={index}
      onIndex={setIndex}
      onClose={() => setIndex(null)}
      alt={(i) => `${bikeTitle(g)}, photo ${i + 1}`}
      actions={editable && (
        <>
          {photos[0]?.path === current.path
            ? <span className="tag bg-accent/20 text-accent">Cover photo</span>
            : <button className="btn btn-ghost" disabled={busy} onClick={() => void act(() => makeBikeCover(g.id, current.path), () => 0)}><Star size={14} /> Make cover</button>}
          <button className="btn btn-ghost text-bad" disabled={busy} onClick={() => void act(() => removeBikePhoto(g.id, current.path), (n) => (n > 1 ? Math.max(0, Math.min(index, n - 2)) : null))}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />} Delete photo
          </button>
        </>
      )}
    />
  ) : null
  return { open: (i: number) => setIndex(i), viewer }
}

/** Small square thumbnails of a bike's photos; tapping one opens the viewer. */
function BikeThumbs({ g, open, size = 'h-14 w-14', limit }: { g: GarageEntry; open: (i: number) => void; size?: string; limit?: number }) {
  const photos = shownPhotos(g)
  const list = limit ? photos.slice(0, limit) : photos
  return (
    <>
      {list.map((p, i) => {
        const more = limit && i === limit - 1 ? photos.length - limit : 0
        return (
          <button key={p.path} type="button" onClick={() => open(i)} aria-label={`Open photo ${i + 1} of ${photos.length}`} className={`relative shrink-0 overflow-hidden rounded-md bg-surface-2 ${size}`}>
            <img src={p.src} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
            {more > 0 && <span className="absolute inset-0 grid place-items-center bg-black/55 text-sm font-bold text-white">+{more}</span>}
          </button>
        )
      })}
    </>
  )
}

/** Overview "My Bike" panel: cover photo with up to 3 more beside it, all opening the viewer. */
function OverviewBikePhotos({ g, editable, fallback }: { g: GarageEntry; editable: boolean; fallback: React.ReactNode }) {
  const { open, viewer } = useBikeViewer(g, editable)
  const photos = shownPhotos(g)
  const cover = (
    <button type="button" onClick={() => open(0)} aria-label="Open bike photos" className="relative block h-40 w-full overflow-hidden rounded-lg">
      <BikePhoto src={photos[0].src} alt={bikeTitle(g)} className="absolute inset-0 h-full w-full" fallback={fallback} />
    </button>
  )
  return (
    <>
      {photos.length > 1 ? (
        <div className="grid grid-cols-[1fr_62px] gap-2">
          {cover}
          <div className="flex flex-col gap-2"><BikeThumbs g={{ ...g, photos: photos.slice(1) }} open={(i) => open(i + 1)} size="h-[48px] w-full" limit={3} /></div>
        </div>
      ) : cover}
      {viewer}
    </>
  )
}

function GarageCard({ g, label, editable }: { g: GarageEntry; label: string; editable: boolean }) {
  const say = useStore((s) => s.say)
  const [busy, setBusy] = useState(false)
  const { open, viewer } = useBikeViewer(g, editable)
  const b = bikeById(g.bikeId)
  if (!b) return null
  const title = `${b.brand} ${b.model}`
  const photos = shownPhotos(g)
  const count = g.photos?.length ?? 0
  const room = BIKE_PHOTO_LIMIT - count
  const act = async (fn: () => Promise<string | null>) => {
    setBusy(true)
    const failed = await fn()
    setBusy(false)
    if (failed) say(failed)
  }
  const hero = <Hero hue={b.hue} className="grid h-24 place-items-center"><div className="relative font-display text-2xl font-extrabold text-white">{title}</div></Hero>
  return (
    <article className="card overflow-hidden">
      {photos.length ? (
        <button type="button" onClick={() => open(0)} aria-label={`Open photos of ${title}`} className="relative block aspect-[16/9] w-full bg-surface-2 text-left">
          <BikePhoto src={photos[0].src} alt={bikeTitle(g)} className="absolute inset-0 h-full w-full" fallback={<div className="absolute inset-0">{hero}</div>} />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-black/70 to-transparent px-4 pb-2.5 pt-8 text-white">
            <span className="font-display text-xl font-extrabold">{title}</span>
            {photos.length > 1 && <span className="flex items-center gap-1 rounded-full bg-black/45 px-2 py-0.5 text-xs font-semibold"><ImageIcon size={12} /> {photos.length}</span>}
          </div>
        </button>
      ) : hero}
      {photos.length > 1 && <div className="flex gap-1.5 overflow-x-auto px-4 pt-3"><BikeThumbs g={g} open={open} size="h-12 w-12" /></div>}
      <div className="p-4">
        <div className="flex items-center justify-between"><span className={`tag ${g.status === 'owned' ? 'bg-accent/20 text-accent' : 'bg-surface-2 text-mute'}`}>{label}</span>{g.year && <span className="text-xs text-mute">{g.year}</span>}</div>
        {g.nickname && <div className="mt-2 font-display text-xl font-bold">“{g.nickname}”</div>}
        {g.mods && <div className="mt-1 flex items-start gap-1.5 text-xs text-mute"><Wrench size={12} className="mt-0.5 shrink-0" /> {g.mods}</div>}
        {editable && (
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-mute">
            {room > 0
              ? <PhotoButtons variant="link" max={room} disabled={busy} onPicked={(bl) => void act(() => addBikePhotos(g.id, bl))} onError={say} cameraLabel="Take photo" galleryLabel="Add photos" />
              : <span>Photo limit reached</span>}
            <span className="tabular-nums">{count}/{BIKE_PHOTO_LIMIT}</span>
            <button className="ml-auto hover:text-bad disabled:opacity-40" disabled={busy} onClick={() => void act(() => removeBike(g.id))}>Remove bike</button>
            {busy && <Loader2 size={14} className="animate-spin text-accent" aria-label="Saving" />}
          </div>
        )}
      </div>
      {viewer}
    </article>
  )
}

function AddGarage({ onClose }: { onClose: () => void }) {
  const [bikeId, setBikeId] = useState(bikes[0].id)
  const [status, setStatus] = useState<'owned' | 'ridden' | 'dream'>('owned')
  const [year, setYear] = useState('')
  const [nickname, setNickname] = useState('')
  const [mods, setMods] = useState('')
  const [photos, setPhotos] = useState<{ id: string; jpeg: Blob; url: string }[]>([])
  const [preparing, setPreparing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const urls = useRef<string[]>([])
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), [])
  const pickPhotos = async (picked: Blob[]) => {
    setErr('')
    setPreparing(true)
    try {
      const ready = await Promise.all(picked.slice(0, BIKE_PHOTO_LIMIT - photos.length).map(async (p) => {
        const jpeg = await toJpeg(p)
        const url = URL.createObjectURL(jpeg)
        urls.current.push(url)
        return { id: crypto.randomUUID(), jpeg, url }
      }))
      setPhotos((x) => [...x, ...ready].slice(0, BIKE_PHOTO_LIMIT))
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Couldn’t use that photo.')
    } finally {
      setPreparing(false)
    }
  }
  return (
    <Modal title="Add to garage" onClose={onClose}>
      <form className="space-y-4" onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        const failed = await addBike({ bikeId, status, year: year ? Number(year) : undefined, nickname: nickname.trim() || undefined, mods: mods.trim() || undefined }, photos.map((p) => p.jpeg))
        setBusy(false)
        if (failed) setErr(failed)
        else onClose()
      }}>
        <Field label="Motorcycle"><select className="input" value={bikeId} onChange={(e) => setBikeId(e.target.value)}>{bikes.map((b) => <option key={b.id} value={b.id}>{b.brand} {b.model}</option>)}</select></Field>
        <Field label="Relationship"><select className="input" value={status} onChange={(e) => setStatus(e.target.value as 'owned')}><option value="owned">I own it</option><option value="ridden">I've ridden it</option><option value="dream">Dream bike</option></select></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Year (optional)"><input className="input" type="number" min="1980" max="2030" value={year} onChange={(e) => setYear(e.target.value)} /></Field><Field label="Nickname"><input className="input" value={nickname} onChange={(e) => setNickname(e.target.value)} /></Field></div>
        <Field label="Modifications" hint="Separate with commas, e.g. Crash guard, Fog lamps"><input className="input" value={mods} maxLength={300} onChange={(e) => setMods(e.target.value)} /></Field>
        <div>
          <div className="mb-1.5 text-xs font-semibold text-mute">Photos of your bike (optional, up to {BIKE_PHOTO_LIMIT}) <span className="font-normal">· the first is the cover</span></div>
          {(photos.length > 0 || preparing) && (
            <ul className="mb-2 flex flex-wrap gap-2" aria-label="Bike photos to add">
              {photos.map((p, i) => (
                <li key={p.id} className="relative">
                  <img src={p.url} alt={`Bike photo ${i + 1}`} className="h-16 w-16 rounded-lg border border-line object-cover" />
                  {i === 0 && <span className="absolute inset-x-0 bottom-0 rounded-b-lg bg-black/55 text-center text-[10px] font-semibold text-white">Cover</span>}
                  <button type="button" onClick={() => setPhotos((x) => x.filter((y) => y.id !== p.id))} disabled={busy} aria-label={`Remove photo ${i + 1}`} className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-ink text-bg shadow"><X size={12} /></button>
                </li>
              ))}
              {preparing && <li className="grid h-16 w-16 place-items-center rounded-lg border border-dashed border-line" role="status" aria-label="Preparing photo"><Loader2 size={16} className="animate-spin text-mute" /></li>}
            </ul>
          )}
          {photos.length < BIKE_PHOTO_LIMIT && <div className="flex flex-wrap gap-2"><PhotoButtons max={BIKE_PHOTO_LIMIT - photos.length} disabled={busy || preparing} onPicked={(b) => void pickPhotos(b)} onError={setErr} cameraLabel="Take photo" galleryLabel="Choose photos" /></div>}
          <p className="mt-1 text-xs text-mute">Location and camera details are removed before upload. Seen by the riders who can see your profile.</p>
        </div>
        {err && <div role="alert" className="text-sm text-bad">{err}</div>}
        <div className="flex justify-end"><button className="btn btn-primary" disabled={busy || preparing}>{busy ? 'Adding…' : 'Add'}</button></div>
      </form>
    </Modal>
  )
}

function EditProfile({ onClose }: { onClose: () => void }) {
  const s = useStore()
  const initial = useMyDetails()
  const [visibility, setVis] = useState(s.profile.visibility)
  return (
    <Modal title="Edit profile" onClose={onClose} wide>
      <ProfileForm
        initial={initial}
        submitLabel="Save changes"
        onSubmit={async (p) => {
          // Everything in the form is public and lives in the backend; visibility of rides/garage/photos stays on this device.
          const failed = await saveProfile(p)
          if (failed) return failed
          if (visibility !== s.profile.visibility) {
            const err = await setVisibility(visibility)
            if (err) return err
          }
          onClose()
          return null
        }}
        secondary={<button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>}
      >
        <Field label="Profile visibility" hint="Who can see your garage, ride highlights and photos. Each ride has its own visibility when you log it.">
          <select className="input" value={visibility} onChange={(e) => setVis(e.target.value as 'public')}><option value="public">Public</option><option value="followers">Followers only</option><option value="private">Private</option></select>
        </Field>
      </ProfileForm>
    </Modal>
  )
}

/** Riding since, style, bike, interests and About me, for any rider's profile. */
function AboutDetails({ d, empty }: { d: { location?: string; ridingSince?: number | null; ridingStyle?: string; bike?: string; interests?: string[]; about?: string }; empty: React.ReactNode }) {
  const rows = [
    [MapPin, 'Location', d.location], [BikeIcon, 'Riding since', ridingSinceLabel(d.ridingSince).replace(/^Riding since /, '')],
    [Mountain, 'Riding style', d.ridingStyle], [Gauge, 'Bike', d.bike],
  ].filter(([, , v]) => v) as [typeof Users, string, string][]
  const interests = d.interests ?? []
  if (!rows.length && !interests.length && !d.about) return <>{empty}</>
  return (
    <dl className="space-y-3 text-sm">
      {rows.map(([I, k, v]) => <div key={k} className="flex gap-3"><I size={16} className="mt-0.5 shrink-0 text-ink/70" /><div className="min-w-0"><dt className="text-[11px] font-bold">{k}</dt><dd className="text-[13px] text-mute">{v}</dd></div></div>)}
      {interests.length > 0 && (
        <div className="flex gap-3"><Camera size={16} className="mt-0.5 shrink-0 text-ink/70" /><div className="min-w-0"><dt className="text-[11px] font-bold">Interests</dt>
          <dd className="mt-1 flex flex-wrap gap-1.5">{interests.map((i) => <span key={i} className="tag bg-surface-2 text-ink/80">{i}</span>)}</dd></div></div>
      )}
      {d.about && <div className="flex gap-3"><Flag size={16} className="mt-0.5 shrink-0 text-ink/70" /><div className="min-w-0"><dt className="text-[11px] font-bold">About me</dt><dd className="whitespace-pre-wrap break-words text-[13px] text-mute">{d.about}</dd></div></div>}
    </dl>
  )
}

export function RiderProfile() {
  const { username } = useParams()
  const session = useStore((s) => s.session)
  const [rider, setRider] = useState<Rider | null | undefined>(undefined)
  const [err, setErr] = useState('')
  const following = useCommunity((c) => (rider ? !!c.following[rider.id] : false))
  const toggleFollow = useCommunity((c) => c.toggleFollow)
  const stats = useRiderStats(rider?.id ?? null, following)
  const feed = useFeed({ authorId: rider?.id }, !!rider)
  const [rides, setRides] = useState<Ride[] | null>(null)
  const [showcase, setShowcase] = useState<Showcase | null>(null)
  useEffect(() => {
    if (!rider) return
    let live = true
    setRides(null)
    // Only rides this rider shared with us come back: public ones, plus followers-only ones if we follow them.
    fetchRides(rider.id).then((r) => live && setRides(r), () => live && setRides([]))
    // Garage, highlights and photos follow the rider's profile visibility; hidden ones simply come back empty.
    fetchShowcase(rider.id).then((x) => live && setShowcase(x), () => live && setShowcase({ garage: [], highlights: [], photos: [] }))
    return () => { live = false }
  }, [rider, following])

  useEffect(() => {
    if (!username || username === session) return
    let live = true
    setRider(undefined)
    setErr('')
    api.fetchProfile(username).then((r) => live && setRider(r), (e: Error) => live && setErr(e.message))
    return () => { live = false }
  }, [username, session])

  if (username === session) return <ProfilePage publicView />
  if (err) return <Empty title="Couldn’t load this rider" hint={err} action={<Link className="btn btn-primary" to="/">Home</Link>} />
  if (rider === undefined) return <div className="grid place-items-center py-20" role="status" aria-label="Loading"><span className="h-6 w-6 animate-spin rounded-full border-2 border-accent border-t-transparent" /></div>
  if (!rider) return <Empty title="Rider not found" action={<Link className="btn btn-primary" to="/">Home</Link>} />
  return (
    <div>
      <div className="card mb-5 overflow-hidden">
        <Hero hue={rider.hue} className="h-32 sm:h-40" />
        <div className="px-5 pb-5">
          <div className="relative -mt-10 flex items-end justify-between"><div className="rounded-full border-4 border-surface bg-surface"><Avatar username={rider.username} name={rider.displayName} hue={rider.hue} src={rider.avatarUrl} size={84} /></div>
            <button className={`btn ${following ? 'btn-ghost' : 'btn-primary'}`} onClick={() => void toggleFollow(rider.id, rider.username)}>{following ? 'Following' : 'Follow'}</button></div>
          <h1 className="mt-3 font-display text-4xl font-extrabold leading-none">{rider.displayName}</h1>
          <div className="text-sm text-mute">@{rider.username}</div>
          {rider.bio && <p className="mt-2">{rider.bio}</p>}
          <div className="mt-2 flex flex-wrap gap-4 text-sm text-mute">
            {rider.location && <span className="flex items-center gap-1"><MapPin size={14} /> {rider.location}</span>}
            {stats && <><span><strong className="text-ink">{stats.posts}</strong> posts</span><span><strong className="text-ink">{stats.followers}</strong> followers</span><span><strong className="text-ink">{stats.following}</strong> following</span></>}
          </div>
        </div>
      </div>
      {(rider.about || rider.ridingSince || rider.ridingStyle || rider.bike || rider.interests.length > 0) && (
        <section className="card mb-5 p-5">
          <h2 className="mb-3 text-[15px] font-extrabold">About {rider.displayName}</h2>
          <AboutDetails d={{ ...rider, location: '' }} empty={null} />
        </section>
      )}
      <RiderRides rides={rides} name={rider.displayName} />
      {showcase && <RiderShowcase s={showcase} />}
      <h2 className="mb-3 font-display text-2xl font-bold text-white">Posts</h2>
      <FeedList feed={feed} empty={<EmptyFeed title="No posts yet" hint={`${rider.displayName} hasn’t posted anything you can see.`} />} />
    </div>
  )
}

/** Another rider's bike on their profile: the cover, with a count when there are more; tap to see them all. */
function ShowcaseBikeThumb({ g, fallback }: { g: GarageEntry; fallback: React.ReactNode }) {
  const { open, viewer } = useBikeViewer(g, false)
  const photos = shownPhotos(g)
  if (!photos.length) return <>{fallback}</>
  return (
    <>
      <button type="button" onClick={() => open(0)} aria-label={`Open ${photos.length} photo${photos.length === 1 ? '' : 's'} of ${bikeTitle(g)}`} className="relative h-14 w-20 shrink-0 overflow-hidden rounded-lg">
        <BikePhoto src={photos[0].src} alt={bikeTitle(g)} className="absolute inset-0 h-full w-full" fallback={fallback} />
        {photos.length > 1 && <span className="absolute bottom-0.5 right-0.5 rounded bg-black/60 px-1 text-[10px] font-bold text-white">{photos.length}</span>}
      </button>
      {viewer}
    </>
  )
}

function RiderShowcase({ s }: { s: Showcase }) {
  if (!s.garage.length && !s.highlights.length && !s.photos.length) return null
  const label = { owned: 'Owns', ridden: 'Has ridden', dream: 'Dream bike' } as const
  return (
    <div className="mb-6 space-y-5">
      {s.garage.length > 0 && (
        <section>
          <h2 className="mb-3 font-display text-2xl font-bold text-white">Garage</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {s.garage.map((g) => {
              const b = bikeById(g.bikeId)
              return (
                <div key={g.id} className="card flex items-center gap-3 p-3.5">
                  <ShowcaseBikeThumb g={g} fallback={<BikeArt hue={b?.hue ?? 20} bikeId={b?.id} className="h-14 w-20 shrink-0 rounded-lg" />} />
                  <div className="min-w-0">
                    <div className="truncate font-bold">{b ? `${b.brand} ${b.model}` : g.bikeId}{g.nickname && <span className="font-normal text-mute"> · “{g.nickname}”</span>}</div>
                    <div className="text-xs text-mute">{label[g.status]}{g.year ? ` · ${g.year}` : ''}</div>
                    {g.mods && <div className="mt-0.5 truncate text-xs text-mute"><Wrench size={11} className="mr-1 inline" />{g.mods}</div>}
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}
      {s.highlights.length > 0 && (
        <section>
          <h2 className="mb-3 font-display text-2xl font-bold text-white">Ride highlights</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {(['best', 'worst', 'dream'] as const).map((k) => {
              const h = s.highlights.find((x) => x.kind === k)
              return h && (
                <div key={k} className="card p-3.5">
                  <div className={`text-[10px] font-bold uppercase tracking-wider ${hlMeta[k].tone}`}>{hlMeta[k].label}</div>
                  <div className="mt-0.5 font-bold">{h.title}</div>
                  {h.location && <div className="text-xs text-mute">{h.location}</div>}
                  {h.description && <p className="mt-1 text-sm text-mute">{h.description}</p>}
                </div>
              )
            })}
          </div>
        </section>
      )}
      {s.photos.length > 0 && (
        <section>
          <h2 className="mb-3 font-display text-2xl font-bold text-white">Photos</h2>
          <PhotoGrid photos={s.photos} />
        </section>
      )}
    </div>
  )
}

function RiderRides({ rides, name }: { rides: Ride[] | null; name: string }) {
  if (!rides) return null
  const done = rides.filter((r) => r.completed)
  const km = Math.round(done.reduce((a, r) => a + r.km, 0))
  return (
    <section className="mb-6">
      <h2 className="mb-3 font-display text-2xl font-bold text-white">Rides <span className="text-base font-semibold text-white/60">· {done.length} ride{done.length === 1 ? '' : 's'} · {km.toLocaleString('en-IN')} km</span></h2>
      {rides.length === 0 ? (
        <p className="card p-4 text-sm text-mute">{name} hasn’t shared any rides with you.</p>
      ) : (
        <div className="card divide-y divide-line">
          {rides.slice(0, 5).map((r) => {
            const route = r.routeId ? routeById(r.routeId) : undefined
            return (
              <div key={r.id} className="flex flex-wrap items-center gap-3 p-3.5">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{r.title}</div>
                  <div className="text-xs text-mute">{fmtDate(r.date)}{route ? ` · ${route.name}` : ''}{r.bikeId ? ` · ${bikeName(r.bikeId)}` : ''}</div>
                </div>
                <VerificationTag level={r.verification} />
                <div className="w-20 text-right font-display text-lg font-extrabold">{r.km} km</div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
