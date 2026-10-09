import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, User } from 'lucide-react'
import { Scene } from '../components/Scene'
import { Tagline, Wordmark } from '../components/Layout'
import { useStore } from '../store'

function Split({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-full lg:grid-cols-[1.05fr_1fr]">
      <Scene slot="login" tone="sunset" shade="bottom" riderX={560} riderScale={1.55} className="min-h-[300px] lg:min-h-screen">
        <div className="flex h-full min-h-[300px] flex-col justify-between p-7 pt-[max(1.75rem,env(safe-area-inset-top))] text-white lg:min-h-screen lg:p-9">
          <div className="flex flex-col gap-2">
            <Wordmark size="lg" dark />
            <Tagline dark className="!text-[10px]" />
          </div>
          <div className="mb-6 mt-24 lg:mt-0">
            <h2 className="text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl">Good Rides<br />Better People</h2>
            <div className="my-4 h-0.5 w-12 rounded bg-accent-2" />
            <p className="max-w-xs text-sm leading-relaxed text-white/90">Discover routes. Meet riders.<br />Share stories. Be part of something bigger.</p>
          </div>
          <div className="hidden gap-8 text-[10px] font-semibold tracking-[.25em] text-white/80 lg:flex"><span>PEOPLE</span><span>ROUTES</span><span>PLACES</span><span>STORIES</span></div>
        </div>
      </Scene>
      <div className="flex flex-col bg-[#fbfaf8] px-6 py-8 sm:px-12 lg:px-16">
        <div className="text-right text-sm text-ink/70">Same Roads. Different Stories.</div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <h1 className="text-2xl font-normal text-ink/90">{title}</h1>
          <div className="-mt-1 mb-2"><Wordmark size="lg" /></div>
          <p className="mb-7 text-[15px] text-mute">{sub}</p>
          {children}
        </div>
        <div className="flex justify-end gap-3 text-xs text-mute"><span>Ride</span><span>· Explore</span><span>· Connect</span></div>
      </div>
    </div>
  )
}

function IconInput({ icon, ...rest }: { icon: React.ReactNode } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/70">{icon}</span>
      <input className="input !h-12 !rounded-xl !pl-11" {...rest} />
    </div>
  )
}

function PasswordInput({ value, onChange, autoComplete, placeholder = 'Password' }: { value: string; onChange: (v: string) => void; autoComplete: string; placeholder?: string }) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/70"><Lock size={17} /></span>
      <input className="input !h-12 !rounded-xl !pl-11 !pr-11" aria-label="Password" placeholder={placeholder} type={show ? 'text' : 'password'} value={value} autoComplete={autoComplete} onChange={(e) => onChange(e.target.value)} />
      <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-mute hover:text-ink" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>
        {show ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </div>
  )
}

const ErrorBox = ({ msg }: { msg: string }) => (
  <div role="alert" className="mb-4 flex items-start gap-2 rounded-xl border border-bad/30 bg-bad/10 px-3 py-2.5 text-sm text-bad">
    <AlertCircle size={16} className="mt-0.5 shrink-0" /> {msg}
  </div>
)

export function Login() {
  const s = useStore()
  const nav = useNavigate()
  const loc = useLocation() as { state?: { from?: string } }
  const [u, setU] = useState('')
  const [p, setP] = useState('')
  const [err, setErr] = useState('')
  if (s.session) return <Navigate to="/" replace />
  return (
    <Split title="Welcome to" sub="Sign in to continue your journey">
      {err && <ErrorBox msg={err} />}
      <form
        className="space-y-3.5"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          if (!u.trim() || !p) return setErr('Enter your username and password.')
          const r = s.login(u, p)
          if (r) return setErr(r)
          nav(loc.state?.from ?? '/', { replace: true })
        }}
      >
        <IconInput icon={<User size={17} />} aria-label="Username" placeholder="Username" value={u} autoComplete="username" onChange={(e) => setU(e.target.value)} autoFocus />
        <PasswordInput value={p} onChange={setP} autoComplete="current-password" />
        <div className="flex items-center justify-between text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-[#b2814f]" /> Remember me</label>
          <button type="button" className="font-medium text-ink hover:underline" onClick={() => s.say('Account recovery is an open question in the PRD (no email sign-in)')}>Forgot password?</button>
        </div>
        <button className="btn btn-dark h-12 w-full !rounded-xl">Sign In <ArrowRight size={17} /></button>
      </form>
      <div className="my-5 flex items-center gap-3 text-xs text-mute"><span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" /></div>
      <Link to="/register" className="btn btn-ghost h-12 w-full !rounded-xl !border-ink/60 font-semibold">Create New Account</Link>
      <div className="mt-6 rounded-xl border border-line bg-white p-3 text-xs text-mute">
        <strong className="text-ink">Prototype demo account:</strong> <code className="text-accent">neelrides</code> / <code className="text-accent">ride1234</code>
        <button type="button" className="ml-2 font-semibold text-accent hover:underline" onClick={() => { setU('neelrides'); setP('ride1234') }}>Fill in</button>
      </div>
    </Split>
  )
}

export function Register() {
  const s = useStore()
  const nav = useNavigate()
  const [u, setU] = useState('')
  const [name, setName] = useState('')
  const [p, setP] = useState('')
  const [err, setErr] = useState('')
  if (s.session) return <Navigate to="/" replace />
  return (
    <Split title="Join" sub="Create your rider identity">
      {err && <ErrorBox msg={err} />}
      <form
        className="space-y-3.5"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          const r = s.register(u, p, name)
          if (r) return setErr(r)
          nav('/profile', { replace: true })
        }}
      >
        <IconInput icon={<User size={17} />} aria-label="Display name" placeholder="Display name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        <IconInput icon={<span className="text-base font-semibold">@</span>} aria-label="Username" placeholder="Username (letters, numbers, . or _)" value={u} autoComplete="username" onChange={(e) => setU(e.target.value)} />
        <PasswordInput value={p} onChange={setP} autoComplete="new-password" placeholder="Password (8+ characters)" />
        <button className="btn btn-dark h-12 w-full !rounded-xl">Create account <ArrowRight size={17} /></button>
      </form>
      <p className="mt-5 text-center text-sm text-mute">Already riding with us? <Link to="/login" className="font-semibold text-ink hover:underline">Sign in</Link></p>
      <p className="mt-3 text-center text-[11px] text-mute/70">Prototype: accounts are stored in this browser only.</p>
    </Split>
  )
}
