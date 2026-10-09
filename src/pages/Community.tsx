import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Check, ChevronRight, Globe, Info, List, Loader2, Lock, Plus, RefreshCw, Search, UserCheck, Users, X } from 'lucide-react'
import { Composer } from '../components/Composer'
import { Scene } from '../components/Scene'
import { Avatar, Empty, Field, Modal, Tabs, compact } from '../components/ui'
import { useStore } from '../store'
import * as api from '../community/api'
import { feedTabs, groupCommunities, validateCommunity } from '../community/feed'
import { useFeed } from '../community/hooks'
import { useCommunity } from '../community/store'
import { CommunityBadge, EmptyFeed, FeedList } from '../community/ui'
import type { Community, FeedTab, Member } from '../community/types'

export default function CommunityPage() {
  const { id: slug } = useParams()
  const nav = useNavigate()
  const userId = useStore((s) => s.userId)
  const { communities, communitiesStatus, memberships, loadCommunities, join, leave } = useCommunity()
  const current = slug ? communities.find((c) => c.slug === slug) : undefined
  const [q, setQ] = useState('')
  const [tab, setTab] = useState<FeedTab>('all')
  const [create, setCreate] = useState(false)
  const [about, setAbout] = useState(false)
  const [listOpen, setListOpen] = useState(false)
  const [riders, setRiders] = useState<number | null>(null)

  useEffect(() => { void loadCommunities() }, [loadCommunities])
  useEffect(() => { api.fetchRiderCount().then(setRiders, () => setRiders(null)) }, [])

  const status = current ? memberships[current.id] : undefined
  const isOwner = !!current && !!userId && current.ownerId === userId
  const locked = !!current && current.visibility === 'private' && status !== 'active'
  const feed = useFeed({ communityId: current?.id, tab }, !slug || !!current)
  const { sections, visible } = groupCommunities(communities, memberships, userId, q)
  const popular = [...communities].filter((c) => c.visibility === 'public').sort((a, b) => b.memberCount - a.memberCount).slice(0, 5)

  if (slug && communitiesStatus === 'ready' && !current) {
    return <Empty title="Community not found" hint="It may have been deleted, or the link is wrong." action={<Link className="btn btn-primary" to="/community">All communities</Link>} />
  }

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
            <Row active={!slug} onClick={() => { nav('/community'); setListOpen(false) }} icon={<span className="grid h-[34px] w-[34px] place-items-center rounded-full bg-accent-soft text-accent"><Globe size={17} /></span>} title="All Community" sub="Posts from everyone" />
            {communitiesStatus === 'loading' && communities.length === 0 && <p className="flex items-center gap-2 px-2 py-4 text-sm text-mute"><Loader2 size={14} className="animate-spin" /> Loading…</p>}
            {communitiesStatus === 'error' && (
              <p className="px-2 py-4 text-sm text-mute">Couldn’t load communities. <button className="font-semibold text-accent" onClick={() => void loadCommunities(true)}>Retry</button></p>
            )}
            {sections.map((g) => (
              <div key={g.title}>
                <div className="px-2 pb-1 pt-3 text-[11px] font-semibold text-mute">{g.title}</div>
                {g.items.map((c) => (
                  <Row key={c.id} active={current?.id === c.id} onClick={() => { nav(`/community/${c.slug}`); setListOpen(false) }} icon={<CommunityBadge c={c} />} title={c.name} sub={`${compact(c.memberCount)} member${c.memberCount === 1 ? '' : 's'}${memberships[c.id] === 'pending' ? ' · requested' : ''}`} lock={c.visibility === 'private'} />
                ))}
              </div>
            ))}
            {communitiesStatus === 'ready' && visible.length === 0 && (
              <p className="px-2 py-6 text-center text-sm text-mute">{q ? `No communities match “${q}”.` : 'No communities yet. Create the first one!'}</p>
            )}
          </div>
        </div>
      </aside>

      {/* ---------- center ---------- */}
      <section className="min-w-0 space-y-4">
        <Scene slot="hero-sunset" tone="sunset" milestone={!current} className="h-48 rounded-2xl sm:h-52">
          <div className="flex h-full flex-col justify-center p-6 text-white sm:p-8">
            <div className="mb-2 text-[10px] font-semibold tracking-[.3em] text-white/85">{current ? categoryLabel(current).toUpperCase() : 'ALL COMMUNITY'}</div>
            <h2 className="text-3xl font-extrabold leading-[1.05] tracking-tight sm:text-4xl">{current ? current.name : <>Same Roads.<br />Different Stories.</>}</h2>
            <p className="mt-2 text-sm text-white/90">{current ? current.description.slice(0, 90) + (current.description.length > 90 ? '…' : '') : 'Share. Discuss. Learn. Ride together.'}</p>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-white/90">
              <span className="flex items-center gap-1.5">{current?.visibility === 'private' ? <Lock size={14} /> : <Globe size={14} />} {current?.visibility === 'private' ? 'Private Group' : 'Open Community'}</span>
              {current ? (
                <span className="flex items-center gap-1.5"><Users size={14} /> {compact(current.memberCount)} member{current.memberCount === 1 ? '' : 's'}</span>
              ) : (
                riders !== null && <span className="flex items-center gap-1.5"><Users size={14} /> {compact(riders)} rider{riders === 1 ? '' : 's'} on BikerSpot</span>
              )}
              {current && (
                <span className="ml-auto flex gap-2">
                  <button className="btn !bg-white/15 !py-1.5 text-white backdrop-blur hover:!bg-white/25" onClick={() => setAbout(true)}><Info size={14} /> About</button>
                  {isOwner ? (
                    <span className="btn !bg-surface !py-1.5 text-ink"><Check size={14} /> Owner</span>
                  ) : status === 'active' ? (
                    <button className="btn !bg-surface !py-1.5 text-ink" onClick={() => void leave(current)} title="Leave community"><Check size={14} /> Joined</button>
                  ) : status === 'pending' ? (
                    <button className="btn !bg-surface !py-1.5 text-ink" onClick={() => void leave(current)}>Requested · Cancel</button>
                  ) : (
                    <button className="btn btn-primary !py-1.5" onClick={() => void join(current)}>{current.visibility === 'private' ? 'Request to join' : 'Join'}</button>
                  )}
                </span>
              )}
            </div>
          </div>
        </Scene>

        {slug && !current ? (
          <div className="card grid place-items-center px-6 py-14" role="status"><Loader2 size={26} className="animate-spin text-accent" /></div>
        ) : locked ? (
          <div className="card grid place-items-center gap-1 px-6 py-14 text-center"><Lock size={36} className="mb-2 text-ink/30" /><div className="font-bold">This group is private</div><p className="max-w-sm text-sm text-mute">Posts and members are visible only to approved members. {status === 'pending' ? 'Your request is waiting for the owner’s approval.' : 'Request to join and the owner will review it.'}</p></div>
        ) : (
          <>
            <Tabs<FeedTab> value={tab} onChange={setTab} tabs={feedTabs} />
            {!current || status === 'active' ? <Composer key={current?.id ?? 'all'} defaultCommunity={current?.id} /> : <div className="card p-4 text-sm text-mute">Join this community to post and reply.</div>}
            <FeedList feed={feed} empty={<EmptyFeed title="No posts yet" hint="Be the first to start a conversation! Share your rides, ask questions, write reviews or create events." />} />
          </>
        )}
      </section>

      {/* ---------- right rail ---------- */}
      <aside className="hidden space-y-4 xl:block" aria-label="Community highlights">
        {popular.length > 0 && (
          <section className="card p-4">
            <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-extrabold">Popular Communities</h2></div>
            <ul className="space-y-3">
              {popular.map((c) => {
                const joined = memberships[c.id] === 'active'
                return (
                  <li key={c.id} className="flex items-center gap-2.5">
                    <CommunityBadge c={c} size={32} />
                    <Link to={`/community/${c.slug}`} className="min-w-0 flex-1"><span className="block truncate text-[13px] font-semibold">{c.name}</span><span className="text-[11px] text-mute">{compact(c.memberCount)} member{c.memberCount === 1 ? '' : 's'}</span></Link>
                    {c.ownerId !== userId && <button className="btn btn-ghost !px-3 !py-1 text-xs" aria-pressed={joined} onClick={() => void (joined ? leave(c) : join(c))}>{joined ? 'Joined' : 'Join'}</button>}
                  </li>
                )
              })}
            </ul>
          </section>
        )}
        <Scene tone="forest" rider={false} shade="bottom" className="h-44 rounded-2xl">
          <div className="flex h-full flex-col justify-end p-4 text-white">
            <div className="text-xl font-extrabold leading-tight">More Rides.<br />More People.</div>
            <Link to="/explore" className="btn btn-primary mt-2 w-fit !py-1.5 text-xs">Explore Routes <ChevronRight size={13} /></Link>
          </div>
        </Scene>
      </aside>

      {create && <CreateGroup onClose={() => setCreate(false)} />}
      {about && current && <AboutModal c={current} isOwner={isOwner} onClose={() => setAbout(false)} />}
    </div>
  )
}

const categoryLabel = (c: Community) => ({ brand: 'Brand community', model: 'Model community', interest: 'Riding interest', group: c.visibility === 'private' ? 'Private group' : 'Riding group' })[c.category]

function Row({ active, onClick, icon, title, sub, lock }: { active: boolean; onClick: () => void; icon: React.ReactNode; title: string; sub: string; lock?: boolean }) {
  return (
    <button onClick={onClick} aria-current={active ? 'page' : undefined} className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors ${active ? 'bg-accent-soft' : 'hover:bg-surface-2'}`}>
      {icon}
      <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-semibold leading-tight">{title}</span><span className="block text-[11px] text-mute">{sub}</span></span>
      {lock ? <Lock size={12} className="text-mute" /> : <ChevronRight size={14} className="text-ink/50" />}
    </button>
  )
}

function AboutModal({ c, isOwner, onClose }: { c: Community; isOwner: boolean; onClose: () => void }) {
  const say = useStore((s) => s.say)
  const me = useStore((s) => s.session)
  const loadCommunities = useCommunity((s) => s.loadCommunities)
  const [members, setMembers] = useState<Member[] | null>(null)
  const [err, setErr] = useState('')
  const load = () => api.fetchMembers(c.id).then(setMembers, (e: Error) => setErr(e.message))
  useEffect(() => { void load() }, [c.id])

  const act = async (fn: () => Promise<void>, done: string) => {
    try {
      await fn()
      say(done)
      await load()
      await loadCommunities(true)
    } catch (e) {
      say(e instanceof Error ? e.message : 'Something went wrong.')
    }
  }
  const active = members?.filter((m) => m.status === 'active') ?? []
  const pending = members?.filter((m) => m.status === 'pending') ?? []

  return (
    <Modal title={c.name} onClose={onClose}>
      <p className="mb-3 text-sm text-mute">{c.description || 'No description yet.'}</p>
      {(c.category === 'brand' || c.category === 'model') && (
        <div className="mb-3 flex items-start gap-2 rounded-xl bg-surface-2 p-3 text-xs text-mute"><Info size={14} className="mt-0.5 shrink-0" /> A rider-run community. Not affiliated with or endorsed by {c.brand ?? 'the manufacturer'}.</div>
      )}
      {c.rules.length > 0 && (
        <>
          <h3 className="mb-1.5 text-sm font-bold">Community rules</h3>
          <ol className="mb-4 list-inside list-decimal space-y-1 text-sm text-mute">{c.rules.map((r) => <li key={r}><span className="text-ink">{r}</span></li>)}</ol>
        </>
      )}
      {isOwner && pending.length > 0 && (
        <>
          <h3 className="mb-1.5 text-sm font-bold">Join requests ({pending.length})</h3>
          <ul className="mb-4 space-y-2">
            {pending.map((m) => (
              <li key={m.rider.id} className="flex items-center gap-2.5 text-sm">
                <Avatar username={m.rider.username} name={m.rider.displayName} hue={m.rider.hue} src={m.rider.avatarUrl} size={28} />
                <span className="min-w-0 flex-1 truncate">{m.rider.displayName} <span className="text-mute">@{m.rider.username}</span></span>
                <button className="btn btn-primary !px-2.5 !py-1 text-xs" onClick={() => void act(() => api.approveMember(c.id, m.rider.id), `Approved @${m.rider.username}`)}><UserCheck size={13} /> Approve</button>
                <button className="btn btn-ghost !px-2 !py-1 text-xs" aria-label={`Decline @${m.rider.username}`} onClick={() => void act(() => api.removeMember(c.id, m.rider.id), 'Request declined')}><X size={13} /></button>
              </li>
            ))}
          </ul>
        </>
      )}
      <h3 className="mb-1.5 text-sm font-bold">Members{members ? ` (${active.length}${active.length === 100 ? '+' : ''})` : ''}</h3>
      {err && <p className="text-sm text-mute">{err} <button className="font-semibold text-accent" onClick={() => { setErr(''); void load() }}><RefreshCw size={12} className="inline" /> Retry</button></p>}
      {!members && !err && <p className="flex items-center gap-2 text-sm text-mute"><Loader2 size={14} className="animate-spin" /> Loading…</p>}
      {members && active.length === 0 && <p className="text-sm text-mute">{c.visibility === 'private' ? 'Members are visible to members only.' : 'No members yet. Be the first to join.'}</p>}
      <ul className="space-y-2">
        {active.map((m) => (
          <li key={m.rider.id} className="flex items-center gap-2.5 text-sm">
            <Avatar username={m.rider.username} name={m.rider.displayName} hue={m.rider.hue} src={m.rider.avatarUrl} size={28} />
            <Link to={m.rider.username === me ? '/profile' : `/u/${m.rider.username}`} onClick={onClose} className="font-medium hover:underline">{m.rider.displayName}</Link>
            {m.role === 'owner' && <span className="tag bg-accent-soft text-accent-ink">Owner</span>}
            {m.rider.username === me && <span className="text-xs text-mute">· You</span>}
            {isOwner && m.role !== 'owner' && (
              <button className="ml-auto text-xs text-mute hover:text-bad" onClick={() => { if (confirm(`Remove @${m.rider.username} from ${c.name}?`)) void act(() => api.removeMember(c.id, m.rider.id), 'Member removed') }}>Remove</button>
            )}
          </li>
        ))}
      </ul>
    </Modal>
  )
}

function CreateGroup({ onClose }: { onClose: () => void }) {
  const create = useCommunity((s) => s.create)
  const nav = useNavigate()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [visibility, setVisibility] = useState<'public' | 'private'>('public')
  const [rules, setRules] = useState('Be respectful\nHelmets on')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <Modal title="Create a community" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault()
          const ruleList = rules.split('\n').map((r) => r.trim()).filter(Boolean)
          const invalid = validateCommunity({ name, description, rules: ruleList })
          if (invalid) return setErr(invalid)
          setBusy(true)
          setErr('')
          try {
            const c = await create({ name, description: description.trim(), visibility, rules: ruleList })
            onClose()
            nav(`/community/${c.slug}`)
          } catch (e2) {
            setErr(e2 instanceof Error ? e2.message : 'Couldn’t create the community.')
            setBusy(false)
          }
        }}
      >
        {err && <div role="alert" className="text-sm text-bad">{err}</div>}
        <Field label="Community name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={50} /></Field>
        <Field label="Description"><textarea className="input" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={240} /></Field>
        <fieldset>
          <legend className="mb-1.5 block text-xs font-semibold text-mute">Visibility</legend>
          <div className="grid grid-cols-2 gap-2">
            {(['public', 'private'] as const).map((v) => (
              <button type="button" key={v} aria-pressed={visibility === v} onClick={() => setVisibility(v)} className={`rounded-xl border p-3 text-left text-sm transition-colors ${visibility === v ? 'border-accent bg-accent-soft' : 'border-line bg-surface'}`}>
                <div className="flex items-center gap-1.5 font-semibold capitalize">{v === 'private' ? <Lock size={14} /> : <Users size={14} />} {v}</div>
                <div className="mt-0.5 text-xs text-mute">{v === 'public' ? 'Anyone can find, read and join.' : 'Riders request to join; you approve them.'}</div>
              </button>
            ))}
          </div>
        </fieldset>
        <Field label="Community rules (one per line)"><textarea className="input" rows={3} value={rules} onChange={(e) => setRules(e.target.value)} /></Field>
        <div className="flex justify-end gap-2"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={busy}>{busy ? <Loader2 size={15} className="animate-spin" /> : 'Create community'}</button></div>
      </form>
    </Modal>
  )
}

// Kept for other pages that deep-link to communities.
export const CommunityDetail = CommunityPage
