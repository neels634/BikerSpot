import { Link, useSearchParams } from 'react-router-dom'
import { Compass, Bike, Route as RouteIcon, Users, User } from 'lucide-react'
import { PostCard, allCommunities } from '../components/cards'
import { Avatar, Empty, PageHeader } from '../components/ui'
import { bikes } from '../data/bikes'
import { destById, destinations, routes } from '../data/destinations'
import { riders } from '../data/social'
import { useStore } from '../store'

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
  const s = useStore()
  const has = (...t: (string | undefined)[]) => t.join(' ').toLowerCase().includes(q)

  const r = q ? riders.filter((x) => x.username !== 'neelrides' && has(x.name, x.username, x.bike, x.location, x.bio)) : []
  // Permission-aware: private communities only surface for approved members.
  const cs = q ? allCommunities(s.customCommunities).filter((c) => (c.visibility === 'public' || s.membership[c.id] === 'active') && has(c.name, c.brand, c.style, c.description)) : []
  const bs = q ? bikes.filter((b) => has(b.brand, b.model, b.category)) : []
  const ds = q ? destinations.filter((d) => has(d.name, d.district, d.category, d.region)) : []
  const rs = q ? routes.filter((x) => has(x.name, destById(x.to)?.name, destById(x.from)?.name)) : []
  const ps = q ? s.posts.filter((p) => has(p.content) && (!p.communityId || p.communityId !== 'pune-weekenders' || s.membership[p.communityId] === 'active')) : []
  const total = r.length + cs.length + bs.length + ds.length + rs.length + ps.length

  return (
    <div>
      <PageHeader title="Search" sub={q ? `${total} result${total === 1 ? '' : 's'} for “${params.get('q')}”` : 'Type in the search bar above.'} />
      {q && total === 0 && <Empty title="No results" hint="Try a brand, model, destination or rider name." />}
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
          <div className="card divide-y divide-line">{cs.map((c) => <Link key={c.id} to={`/community/${c.id}`} className="flex items-center justify-between p-3.5 hover:bg-surface-2"><span>{c.name}</span><span className="text-xs text-mute">{c.kind}</span></Link>)}</div>
        </Group>
      )}
      {r.length > 0 && (
        <Group title="Riders" icon={<User size={20} />}>
          <div className="card divide-y divide-line">{r.map((x) => <Link key={x.username} to={`/u/${x.username}`} className="flex items-center gap-3 p-3.5 hover:bg-surface-2"><Avatar username={x.username} size={34} /><div><div className="font-semibold">{x.name}</div><div className="text-xs text-mute">@{x.username} · {x.bike}</div></div></Link>)}</div>
        </Group>
      )}
      {ps.length > 0 && (
        <Group title="Discussions" icon={<Users size={20} />}>
          <div className="space-y-3">{ps.slice(0, 6).map((p) => <PostCard key={p.id} post={p} />)}</div>
        </Group>
      )}
    </div>
  )
}
