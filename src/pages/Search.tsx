import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Compass, Bike, Loader2, Route as RouteIcon, Users, User } from 'lucide-react'
import { Avatar, Empty, PageHeader } from '../components/ui'
import { bikes } from '../data/bikes'
import { destById, destinations, routes } from '../data/destinations'
import { useStore } from '../store'
import * as api from '../community/api'
import { groupCommunities } from '../community/feed'
import { useFeed } from '../community/hooks'
import { useCommunity } from '../community/store'
import { FeedList } from '../community/ui'
import type { RiderProfile } from '../community/types'

function Group({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="mb-7">
      <h2 className="mb-3 flex items-center gap-2 font-display text-2xl font-bold"><span className="text-accent">{icon}</span> {title}</h2>
      {children}
    </section>
  )
}

export default function SearchPage() {
  const [params] = useSearchParams()
  const q = (params.get('q') ?? '').trim().toLowerCase()
  const userId = useStore((s) => s.userId)
  const me = useStore((s) => s.session)
  const { communities, memberships, loadCommunities } = useCommunity()
  const has = (...t: (string | undefined | null)[]) => t.join(' ').toLowerCase().includes(q)
  const [r, setR] = useState<RiderProfile[] | null>(null)
  const posts = useFeed({ search: q, limit: 10 }, !!q)

  useEffect(() => { void loadCommunities() }, [loadCommunities])
  useEffect(() => {
    setR(null)
    if (!q) return
    let live = true
    api.searchRiders(q).then((x) => live && setR(x.filter((p) => p.username !== me)), () => live && setR([]))
    return () => { live = false }
  }, [q, me])

  // Permission-aware: private communities only surface for their members.
  const cs = q ? groupCommunities(communities, memberships, userId, q).visible : []
  const bs = q ? bikes.filter((b) => has(b.brand, b.model, b.category)) : []
  const ds = q ? destinations.filter((d) => has(d.name, d.district, d.category, d.region)) : []
  const rs = q ? routes.filter((x) => has(x.name, destById(x.to)?.name, destById(x.from)?.name)) : []
  const searching = !!q && (r === null || posts.status === 'loading')
  const ps = q ? posts.posts : []
  const total = (r?.length ?? 0) + cs.length + bs.length + ds.length + rs.length + ps.length

  return (
    <div>
      <PageHeader title="Search" sub={q ? (searching ? 'Searching…' : `${total} result${total === 1 ? '' : 's'} for “${params.get('q')}”`) : 'Type in the search bar above.'} />
      {searching && total === 0 && <div className="grid place-items-center py-10"><Loader2 size={24} className="animate-spin text-accent" /></div>}
      {q && !searching && total === 0 && <Empty title="No results" hint="Try a brand, model, destination or rider name." />}
      {rs.length + ds.length > 0 && (
        <Group title="Routes & destinations" icon={<Compass size={20} />}>
          <div className="card divide-y divide-line">
            {rs.map((x) => <Link key={x.id} to={`/explore/${x.id}`} className="flex items-center justify-between gap-3 p-3.5 hover:bg-surface-2"><span className="flex items-center gap-2"><RouteIcon size={15} className="text-mute" /> {x.name}</span><span className="text-xs text-mute">{x.km} km</span></Link>)}
            {ds.map((d) => <Link key={d.id} to={`/explore`} className="flex items-center justify-between gap-3 p-3.5 hover:bg-surface-2"><span>{d.name}</span><span className="text-xs text-mute">{d.category} · {d.district}</span></Link>)}
          </div>
        </Group>
      )}
      {bs.length > 0 && (
        <Group title="Motorcycles" icon={<Bike size={20} />}>
          <div className="card divide-y divide-line">{bs.map((b) => <Link key={b.id} to={`/bikes/${b.id}`} className="flex items-center justify-between p-3.5 hover:bg-surface-2"><span>{b.brand} {b.model}</span><span className="text-xs text-mute">{b.category} · {b.cc} cc</span></Link>)}</div>
        </Group>
      )}
      {cs.length > 0 && (
        <Group title="Communities" icon={<Users size={20} />}>
          <div className="card divide-y divide-line">{cs.map((c) => <Link key={c.id} to={`/community/${c.slug}`} className="flex items-center justify-between p-3.5 hover:bg-surface-2"><span>{c.name}</span><span className="text-xs text-mute">{c.memberCount} member{c.memberCount === 1 ? '' : 's'}</span></Link>)}</div>
        </Group>
      )}
      {r && r.length > 0 && (
        <Group title="Riders" icon={<User size={20} />}>
          <div className="card divide-y divide-line">{r.map((x) => <Link key={x.id} to={`/u/${x.username}`} className="flex items-center gap-3 p-3.5 hover:bg-surface-2"><Avatar username={x.username} name={x.displayName} hue={x.hue} src={x.avatarUrl} size={34} /><div><div className="font-semibold">{x.displayName}</div><div className="text-xs text-mute">@{x.username}{x.location ? ` · ${x.location}` : ''}</div></div></Link>)}</div>
        </Group>
      )}
      {ps.length > 0 && (
        <Group title="Discussions" icon={<Users size={20} />}>
          <FeedList feed={posts} empty={null} />
        </Group>
      )}
    </div>
  )
}
