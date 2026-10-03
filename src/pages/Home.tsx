import { useMemo, useState } from 'react'
import { Link, useNavigate, useOutletContext } from 'react-router-dom'
import { ArrowRight, Bike, ChevronRight, Compass, MapPin, MessagesSquare, Mountain, Users } from 'lucide-react'
import { Composer } from '../components/Composer'
import { PostCard, RouteCard, feedTabs, matchFeedTab, type FeedTab } from '../components/cards'
import { Scene } from '../components/Scene'
import { Tabs } from '../components/ui'
import { routes } from '../data/destinations'
import { useStore } from '../store'

const tiles = [
  { to: '/explore', title: 'Find Routes', sub: 'Plan your next ride', icon: MapPin },
  { to: '/community', title: 'Join Community', sub: 'Meet riders like you', icon: Users },
  { to: '/explore', title: 'Discover Places', sub: 'Hidden gems around you', icon: Mountain },
  { to: '/bikes', title: 'Browse Bikes', sub: 'Reviews, specs and more', icon: Bike },
]

export default function HomePage() {
  const s = useStore()
  const nav = useNavigate()
  const { openCompose } = useOutletContext<{ openCompose: () => void }>()
  const [tab, setTab] = useState<FeedTab>('all')
  const featured = [routes[1], routes[6], routes[4], routes[2], routes[13]]

  const posts = useMemo(
    () =>
      [...s.posts]
        .sort((a, b) => b.createdAt - a.createdAt)
        // Private groups only show to their approved members.
        .filter((p) => !p.communityId || p.communityId !== 'pune-weekenders' || s.membership[p.communityId] === 'active')
        .filter((p) => matchFeedTab(tab, p)),
    [s.posts, s.membership, tab],
  )

  return (
    <div className="space-y-5">
      <Scene slot="hero-sunset" tone="sunset" milestone className="h-64 rounded-2xl sm:h-72">
        <div className="flex h-full flex-col justify-center p-7 text-white sm:p-10">
          <div className="mb-3 text-[11px] font-semibold tracking-[.3em] text-white/85">EXPLORE · RIDE · BELONG</div>
          <h1 className="text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl">Same Roads.<br />Different Stories.</h1>
          <p className="mt-3 max-w-md text-sm text-white/90">A community of riders, routes and real experiences.</p>
          <div className="mt-5"><button className="btn btn-primary !px-6" onClick={() => nav('/explore')}>Explore Now <ArrowRight size={16} /></button></div>
        </div>
      </Scene>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {tiles.map(({ to, title, sub, icon: Icon }) => (
          <Link key={title} to={to} className="card flex items-center gap-3 p-4 transition-shadow hover:shadow-md">
            <Icon size={26} className="shrink-0 text-ink" strokeWidth={1.8} />
            <span className="min-w-0 flex-1"><span className="block text-sm font-bold">{title}</span><span className="block truncate text-xs text-mute">{sub}</span></span>
            <ChevronRight size={16} className="text-ink/70" />
          </Link>
        ))}
      </div>

      <section aria-labelledby="tours">
        <div className="mb-3 flex items-end justify-between">
          <h2 id="tours" className="text-xl font-extrabold">Tours for you</h2>
          <Link to="/explore" className="flex items-center gap-1 text-sm font-semibold text-accent hover:underline">Explore all <ArrowRight size={14} /></Link>
        </div>
        <div className="no-scrollbar -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6">
          {featured.map((r) => (
            <div key={r.id} className="flex w-72 shrink-0 snap-start flex-col [&>div]:flex-1"><RouteCard route={r} compactCard /></div>
          ))}
        </div>
      </section>

      <section aria-labelledby="feed">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3 border-b border-line">
          <h2 id="feed" className="text-xl font-extrabold">Community Feed</h2>
          <div className="-mb-px"><Tabs<FeedTab> flush value={tab} onChange={setTab} tabs={feedTabs.map((t) => ({ id: t.id, label: t.label }))} /></div>
        </div>
        <div className="mb-3"><Composer /></div>
        <div className="space-y-3">
          {posts.length === 0 ? (
            <div className="card grid place-items-center gap-1 px-6 py-14 text-center">
              <MessagesSquare size={44} className="mb-2 text-ink/30" strokeWidth={1.4} />
              <div className="font-bold">Be the first to start a conversation</div>
              <p className="max-w-sm text-sm text-mute">Share your rides, ask questions, review bikes or post upcoming events.</p>
              <button className="btn btn-primary mt-3 !px-7" onClick={openCompose}>Create a Post</button>
            </div>
          ) : (
            posts.map((p) => <PostCard key={p.id} post={p} />)
          )}
        </div>
      </section>
      <p className="flex items-center gap-1.5 pb-2 text-[11px] text-mute"><Compass size={12} /> Prototype build · sample data only. Route distances and bike specs are illustrative.</p>
    </div>
  )
}
