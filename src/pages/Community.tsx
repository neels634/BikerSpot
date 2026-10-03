import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Check, ChevronRight, Flame, Globe, Info, List, Lock, MessagesSquare, Plus, Search, Users } from 'lucide-react'
import { PostCard, allCommunities, feedTabs, matchFeedTab, type FeedTab } from '../components/cards'
import { Composer } from '../components/Composer'
import { BrandBadge, Scene } from '../components/Scene'
import { Avatar, Field, Modal, Tabs, compact } from '../components/ui'
import { riders } from '../data/social'
import type { Community } from '../data/types'
import { useStore } from '../store'

const TRENDING = [
  { t: 'Monsoon Rides', n: 523 }, { t: 'Best Riding Jackets', n: 418 }, { t: 'Lonavala Routes', n: 376 }, { t: 'Touring Tips', n: 298 }, { t: 'Helmet Recommendations', n: 261 },
]

function Badge({ c, size = 34 }: { c: Community; size?: number }) {
  if (c.group === 'creator') return <Avatar username={c.owner} size={size} />
  if (c.brand && c.official) return <BrandBadge name={c.brand} size={size} />
  return (
    <span aria-hidden className="grid shrink-0 place-items-center rounded-full text-white" style={{ width: size, height: size, background: `hsl(${c.hue} 45% 38%)` }}>
      {c.visibility === 'private' ? <Lock size={size * 0.42} /> : <Users size={size * 0.46} />}
    </span>
  )
}

export default function CommunityPage() {
  const { id } = useParams()
  const s = useStore()
  const nav = useNavigate()
  const all = allCommunities(s.customCommunities)
  const current = id ? all.find((c) => c.id === id) : undefined
  const [q, setQ] = useState('')
  const [tab, setTab] = useState<FeedTab>('all')
  const [create, setCreate] = useState(false)
  const [about, setAbout] = useState(false)
  const [listOpen, setListOpen] = useState(false)

  const matches = (c: Community) => !q || `${c.name} ${c.brand ?? ''} ${c.style ?? ''} ${c.description}`.toLowerCase().includes(q.toLowerCase())
  // Private groups are only discoverable by their members.
  const visible = all.filter((c) => (c.visibility === 'public' || s.membership[c.id]) && matches(c))
  const groups: { title: string; items: Community[] }[] = [
    { title: 'Official Brands', items: visible.filter((c) => c.group === 'brand') },
    { title: 'Biker YouTubers', items: visible.filter((c) => c.group === 'creator') },
    { title: 'Models & Interests', items: visible.filter((c) => c.group === 'model' || c.group === 'interest') },
    { title: 'Riding Groups', items: visible.filter((c) => c.group === 'friends' || c.custom) },
  ]

  const status = current ? s.membership[current.id] : undefined
  const locked = !!current && current.visibility === 'private' && status !== 'active'
  const posts = useMemo(
    () =>
      s.posts
        .filter((p) => (current ? p.communityId === current.id : !p.communityId || p.communityId !== 'pune-weekenders' || s.membership[p.communityId] === 'active'))
        .filter((p) => matchFeedTab(tab, p))
        .sort((a, b) => b.createdAt - a.createdAt),
    [s.posts, s.membership, current, tab],
  )
  const popular = all.filter((c) => c.official).slice(0, 4).concat(all.filter((c) => c.group === 'creator').slice(0, 1), all.filter((c) => c.id === 'touring101'))

  return (
    <div className="grid gap-4 lg:grid-cols-[250px_minmax(0,1fr)] xl:grid-cols-[250px_minmax(0,1fr)_270px]">
      {/* ---------- left: community list ---------- */}
      <aside className="card flex flex-col p-3 lg:sticky lg:top-16 lg:max-h-[calc(100vh-5rem)] lg:self-start">
        <div className="flex items-center justify-between px-1 pb-2">
          <h1 className="text-lg font-extrabold">Communities</h1>
          <button className="rounded-lg p-1.5 text-mute hover:bg-surface-2 lg:hidden" aria-label="Toggle community list" aria-expanded={listOpen} onClick={() => setListOpen(!listOpen)}><List size={18} /></button>
        </div>
        <div className={`${listOpen ? 'flex' : 'hidden'} min-h-0 flex-1 flex-col lg:flex`}>
          <div className="relative">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mute" />
            <input className="input !h-9 !bg-surface-2 !pl-8 !text-[13px]" placeholder="Search communities…" aria-label="Search communities" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <button className="btn btn-primary mt-2.5 w-full" onClick={() => setCreate(true)}><Plus size={15} /> Create Community</button>
          <div className="no-scrollbar mt-2 min-h-0 flex-1 space-y-0.5 overflow-y-auto pr-0.5">
            <Row active={!current} onClick={() => { nav('/community'); setListOpen(false) }} icon={<span className="grid h-[34px] w-[34px] place-items-center rounded-full bg-[#f3e8da] text-accent"><Globe size={17} /></span>} title="All Community" sub="Open to everyone" />
            {groups.map((g) => g.items.length > 0 && (
              <div key={g.title}>
                <div className="px-2 pb-1 pt-3 text-[11px] font-semibold text-mute">{g.title}</div>
                {g.items.map((c) => (
                  <Row key={c.id} active={current?.id === c.id} onClick={() => { nav(`/community/${c.id}`); setListOpen(false) }} icon={<Badge c={c} />} title={c.name} sub={`${compact(c.members + (s.membership[c.id] === 'active' && !c.custom ? 1 : 0))} members`} lock={c.visibility === 'private'} />
                ))}
              </div>
            ))}
            {visible.length === 0 && <p className="px-2 py-6 text-center text-sm text-mute">No communities match “{q}”.</p>}
          </div>
        </div>
      </aside>

      {/* ---------- center ---------- */}
      <section className="min-w-0 space-y-4">
        <Scene slot="hero-sunset" tone="sunset" milestone={!current} className="h-48 rounded-2xl sm:h-52">
          <div className="flex h-full flex-col justify-center p-6 text-white sm:p-8">
            <div className="mb-2 text-[10px] font-semibold tracking-[.3em] text-white/85">{current ? current.kind.toUpperCase() : 'ALL COMMUNITY'}</div>
            <h2 className="text-3xl font-extrabold leading-[1.05] tracking-tight sm:text-4xl">{current ? current.name : <>Same Roads.<br />Different Stories.</>}</h2>
            <p className="mt-2 text-sm text-white/90">{current ? current.description.slice(0, 90) + (current.description.length > 90 ? '…' : '') : 'Share. Discuss. Learn. Ride together.'}</p>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-white/90">
              <span className="flex items-center gap-1.5">{current?.visibility === 'private' ? <Lock size={14} /> : <Globe size={14} />} {current ? (current.visibility === 'private' ? 'Private Group' : 'Open Community') : 'Open Community'}</span>
              <span className="flex items-center gap-1.5"><Users size={14} /> {current ? `${compact(current.members + (status === 'active' && !current.custom ? 1 : 0))} members` : '428K members'}</span>
              {current && (
                <span className="ml-auto flex gap-2">
                  <button className="btn !bg-white/15 !py-1.5 text-white backdrop-blur hover:!bg-white/25" onClick={() => setAbout(true)}><Info size={14} /> About</button>
                  {status === 'active' ? (
                    <button className="btn !bg-white !py-1.5 text-ink" onClick={() => s.leaveCommunity(current.id)}><Check size={14} /> Joined</button>
                  ) : status === 'pending' ? (
                    <button className="btn !bg-white !py-1.5 text-ink" onClick={() => s.leaveCommunity(current.id)}>Requested · Cancel</button>
                  ) : (
                    <button className="btn btn-primary !py-1.5" onClick={() => s.joinCommunity(current)}>{current.visibility === 'private' ? 'Request to join' : 'Join'}</button>
                  )}
                </span>
              )}
            </div>
          </div>
        </Scene>

        {locked ? (
          <div className="card grid place-items-center gap-1 px-6 py-14 text-center"><Lock size={36} className="mb-2 text-ink/30" /><div className="font-bold">This group is private</div><p className="max-w-sm text-sm text-mute">Posts and members are visible only to approved members. Request to join and the group admins will review it.</p></div>
        ) : (
          <>
            <Tabs<FeedTab> value={tab} onChange={setTab} tabs={[...feedTabs, { id: 'media' as FeedTab, label: 'Media' }]} />
            {(!current || status === 'active') ? <Composer defaultCommunity={current?.id} /> : <div className="card p-4 text-sm text-mute">Join this community to post and reply.</div>}
            {posts.length === 0 ? (
              <div className="card grid place-items-center gap-1 px-6 py-14 text-center">
                <MessagesSquare size={44} className="mb-2 text-ink/30" strokeWidth={1.4} />
                <div className="font-bold">No posts yet</div>
                <p className="max-w-sm text-sm text-mute">Be the first to start a conversation! Share your rides, ask questions, write reviews or create events.</p>
              </div>
            ) : (
              <div className="space-y-3">{posts.map((p) => <PostCard key={p.id} post={p} />)}</div>
            )}
          </>
        )}
      </section>

      {/* ---------- right rail ---------- */}
      <aside className="hidden space-y-4 xl:block" aria-label="Community highlights">
        <section className="card p-4">
          <div className="mb-3 flex items-center justify-between"><h2 className="flex items-center gap-1.5 text-sm font-extrabold"><Flame size={15} className="text-[#e5533d]" /> Trending Topics</h2><button className="text-[11px] font-semibold text-accent" onClick={() => nav('/search?q=ride')}>See All →</button></div>
          <ol className="space-y-3">
            {TRENDING.map((t, i) => (
              <li key={t.t}><Link to={`/search?q=${encodeURIComponent(t.t.split(' ')[0])}`} className="flex gap-3"><span className="w-3 text-sm font-extrabold text-ink/80">{i + 1}</span><span><span className="block text-[13px] font-semibold leading-tight">{t.t}</span><span className="text-[11px] text-mute">{t.n} posts</span></span></Link></li>
            ))}
          </ol>
        </section>
        <section className="card p-4">
          <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-extrabold">Popular Communities</h2></div>
          <ul className="space-y-3">
            {popular.map((c) => {
              const joined = s.membership[c.id] === 'active'
              return (
                <li key={c.id} className="flex items-center gap-2.5">
                  <Badge c={c} size={32} />
                  <Link to={`/community/${c.id}`} className="min-w-0 flex-1"><span className="block truncate text-[13px] font-semibold">{c.name}</span><span className="text-[11px] text-mute">{compact(c.members)} members</span></Link>
                  <button className="btn btn-ghost !px-3 !py-1 text-xs" aria-pressed={joined} onClick={() => (joined ? s.leaveCommunity(c.id) : s.joinCommunity(c))}>{joined ? 'Joined' : 'Join'}</button>
                </li>
              )
            })}
          </ul>
        </section>
        <Scene tone="forest" rider={false} shade="bottom" className="h-44 rounded-2xl">
          <div className="flex h-full flex-col justify-end p-4 text-white">
            <div className="text-xl font-extrabold leading-tight">More Rides.<br />More People.</div>
            <Link to="/explore" className="btn btn-primary mt-2 w-fit !py-1.5 text-xs">Explore Routes <ChevronRight size={13} /></Link>
          </div>
        </Scene>
      </aside>

      {create && <CreateGroup onClose={() => setCreate(false)} />}
      {about && current && <AboutModal c={current} onClose={() => setAbout(false)} />}
    </div>
  )
}

function Row({ active, onClick, icon, title, sub, lock }: { active: boolean; onClick: () => void; icon: React.ReactNode; title: string; sub: string; lock?: boolean }) {
  return (
    <button onClick={onClick} aria-current={active ? 'page' : undefined} className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors ${active ? 'bg-[#f3e8da]' : 'hover:bg-surface-2'}`}>
      {icon}
      <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-semibold leading-tight">{title}</span><span className="block text-[11px] text-mute">{sub}</span></span>
      {lock ? <Lock size={12} className="text-mute" /> : <ChevronRight size={14} className="text-ink/50" />}
    </button>
  )
}

function AboutModal({ c, onClose }: { c: Community; onClose: () => void }) {
  const s = useStore()
  const members = [...new Set([c.owner, ...riders.filter((r) => r.username !== 'neelrides').slice(0, 4).map((r) => r.username)])]
  return (
    <Modal title={c.name} onClose={onClose}>
      <p className="mb-3 text-sm text-mute">{c.description}</p>
      {c.note && <div className="mb-3 flex items-start gap-2 rounded-xl bg-surface-2 p-3 text-xs text-mute"><Info size={14} className="mt-0.5 shrink-0" /> {c.note}</div>}
      <h3 className="mb-1.5 text-sm font-bold">Community rules</h3>
      <ol className="mb-4 list-inside list-decimal space-y-1 text-sm text-mute">{c.rules.map((r) => <li key={r}><span className="text-ink">{r}</span></li>)}</ol>
      <h3 className="mb-1.5 text-sm font-bold">Members</h3>
      <ul className="space-y-2">
        {members.map((u) => <li key={u} className="flex items-center gap-2.5 text-sm"><Avatar username={u} size={28} /><Link to={`/u/${u}`} onClick={onClose} className="font-medium hover:underline">{riders.find((r) => r.username === u)?.name}</Link>{u === c.owner && <span className="tag bg-[#f3e8da] text-[#7a5428]">Owner</span>}</li>)}
        {s.membership[c.id] === 'active' && <li className="flex items-center gap-2.5 text-sm"><Avatar username={s.session!} size={28} /> {s.profile.displayName} <span className="text-xs text-mute">· You</span></li>}
      </ul>
      {c.owner === s.session && <div className="mt-4 rounded-xl border border-accent/30 bg-[#fbf5ec] p-3 text-xs text-mute"><strong className="text-ink">Moderator tools:</strong> report queue 0 · join requests 0. Moderation actions would be written to the audit log.</div>}
    </Modal>
  )
}

function CreateGroup({ onClose }: { onClose: () => void }) {
  const create = useStore((s) => s.createCommunity)
  const nav = useNavigate()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [visibility, setVisibility] = useState<'public' | 'private'>('public')
  const [rules, setRules] = useState('Be respectful\nHelmets on')
  const [err, setErr] = useState('')
  return (
    <Modal title="Create a community" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (name.trim().length < 3) return setErr('Give your group a name (3+ characters).')
          const id = create({ name: name.trim(), description: description.trim() || 'A new riding group.', kind: 'Friend group', group: 'friends', visibility, rules: rules.split('\n').map((r) => r.trim()).filter(Boolean) })
          onClose()
          nav(`/community/${id}`)
        }}
      >
        {err && <div role="alert" className="text-sm text-bad">{err}</div>}
        <Field label="Group name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={50} /></Field>
        <Field label="Description"><textarea className="input" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={240} /></Field>
        <Field label="Visibility">
          <div className="grid grid-cols-2 gap-2">
            {(['public', 'private'] as const).map((v) => (
              <button type="button" key={v} aria-pressed={visibility === v} onClick={() => setVisibility(v)} className={`rounded-xl border p-3 text-left text-sm transition-colors ${visibility === v ? 'border-accent bg-[#f3e8da]' : 'border-line bg-surface'}`}>
                <div className="flex items-center gap-1.5 font-semibold capitalize">{v === 'private' ? <Lock size={14} /> : <Users size={14} />} {v}</div>
                <div className="mt-0.5 text-xs text-mute">{v === 'public' ? 'Anyone can find and join.' : 'Join by request or invite only.'}</div>
              </button>
            ))}
          </div>
        </Field>
        <Field label="Group rules (one per line)"><textarea className="input" rows={3} value={rules} onChange={(e) => setRules(e.target.value)} /></Field>
        <div className="flex justify-end gap-2"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary">Create community</button></div>
      </form>
    </Modal>
  )
}

// Kept for other pages that deep-link to communities.
export const CommunityDetail = CommunityPage
