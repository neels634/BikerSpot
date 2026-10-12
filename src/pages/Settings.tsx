import { Link, useNavigate } from 'react-router-dom'
import { Bell, ImageIcon, LogOut, Moon, RotateCcw, ShieldCheck, User } from 'lucide-react'
import { useStore } from '../store'
import { signOut } from '../backend/auth'
import { loadMyRides } from '../rides/sync'
import { setVisibility } from '../showcase/actions'
import { loadMyShowcase } from '../showcase/sync'
import { PHOTO_CREDITS } from '../data/photos'
import { useResolvedTheme, useTheme } from '../theme'

export default function SettingsPage() {
  const s = useStore()
  const nav = useNavigate()
  const { mode, setMode } = useTheme()
  const resolved = useResolvedTheme()
  const darkOn = resolved === 'dark'
  const Row = ({ icon, title, sub, children }: { icon: React.ReactNode; title: string; sub: string; children: React.ReactNode }) => (
    <div className="flex flex-wrap items-center gap-3 p-4">
      <span className="grid h-10 w-10 place-items-center rounded-full bg-accent-soft text-accent">{icon}</span>
      <div className="min-w-0 flex-1"><div className="font-bold">{title}</div><div className="text-xs text-mute">{sub}</div></div>
      {children}
    </div>
  )
  return (
    <div className="max-w-2xl">
      <h1 className="mb-1 text-3xl font-extrabold">Settings</h1>
      <p className="mb-5 text-sm text-mute">Signed in as <strong className="text-ink">@{s.session}</strong>.</p>
      <div className="card divide-y divide-line">
        <Row icon={<User size={18} />} title="Profile" sub="Name, bio, About me and visibility"><Link to="/profile?tab=settings" className="btn btn-ghost">Manage</Link></Row>
        <Row icon={<Moon size={18} />} title="Dark mode" sub={mode === 'system' ? `Following your device setting (currently ${resolved})` : 'Saved on this device'}>
          <div className="flex flex-col items-end gap-1.5">
            <button
              type="button"
              role="switch"
              aria-checked={darkOn}
              aria-label="Dark mode"
              onClick={() => setMode(darkOn ? 'light' : 'dark')}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors ${darkOn ? 'border-accent bg-accent' : 'border-line bg-surface-2'}`}
            >
              <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${darkOn ? 'translate-x-6' : 'translate-x-1'}`} />
            </button>
            <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-mute">
              <input type="checkbox" className="accent-[var(--color-accent)]" checked={mode === 'system'} onChange={(e) => setMode(e.target.checked ? 'system' : resolved)} />
              Match device
            </label>
          </div>
        </Row>
        <Row icon={<ShieldCheck size={18} />} title="Profile visibility" sub="Who can see your garage, ride highlights and photos">
          <select className="input !w-auto" aria-label="Profile visibility" value={s.profile.visibility} onChange={(e) => void setVisibility(e.target.value as 'public').then((err) => err && s.say(err))}><option value="public">Public</option><option value="followers">Followers only</option><option value="private">Private</option></select>
        </Row>
        <Row icon={<Bell size={18} />} title="Notifications" sub="See activity from riders and communities"><Link to="/notifications" className="btn btn-ghost">Open</Link></Row>
        <Row icon={<ImageIcon size={18} />} title="Poster studio" sub="Turn a ride or route into a shareable graphic"><Link to="/poster" className="btn btn-ghost">Open</Link></Row>
        <Row icon={<RotateCcw size={18} />} title="Clear device data" sub="Remove saved routes, favourite bikes, the compare list and achievement notices from this device, and reload your rides, garage and photos from your account. Nothing in your account is deleted.">
          <button className="btn btn-danger" onClick={() => { if (confirm('Clear the saved items on this device and reload your account data?')) { s.resetDemo(); void loadMyRides().then(loadMyShowcase); s.say('Device data cleared') } }}>Clear</button>
        </Row>
        <Row icon={<LogOut size={18} />} title="Sign out" sub="End this session on this device"><button className="btn btn-dark" onClick={() => { void signOut(); nav('/login') }}>Sign out</button></Row>
      </div>
      <details className="card mt-4 p-4 text-sm">
        <summary className="cursor-pointer font-bold">Photo credits ({PHOTO_CREDITS.length})</summary>
        <p className="mt-2 text-xs text-mute">Photographs are from Wikimedia Commons under free licenses (CC BY / CC BY-SA / CC0 / public domain), resized and cropped.</p>
        <ul className="mt-3 space-y-1.5 text-xs text-mute">
          {PHOTO_CREDITS.map((c) => (
            <li key={c.file}>{c.page ? <a className="text-ink underline-offset-2 hover:underline" href={c.page} target="_blank" rel="noreferrer">{c.title}</a> : <span className="text-ink">{c.title}</span>} — {c.artist} · {c.license}</li>
          ))}
        </ul>
      </details>
    </div>
  )
}
