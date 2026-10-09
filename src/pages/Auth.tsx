import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { AlertCircle, ArrowRight, CheckCircle2, Eye, EyeOff, KeyRound, Loader2, Lock, Mail, MailCheck, User } from 'lucide-react'
import { Scene } from '../components/Scene'
import { Tagline, Wordmark } from '../components/Layout'
import { requestPasswordReset, resetLinkError, setNewPassword, signInWithEmail, signUp, useAuth } from '../backend/auth'
import { backendReady } from '../backend/supabase'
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
      <div className="flex flex-col bg-panel px-6 py-8 sm:px-12 lg:px-16">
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

function PasswordInput({ value, onChange, autoComplete, placeholder = 'Password', label = 'Password' }: { value: string; onChange: (v: string) => void; autoComplete: string; placeholder?: string; label?: string }) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/70"><Lock size={17} /></span>
      <input className="input !h-12 !rounded-xl !pl-11 !pr-11" aria-label={label} placeholder={placeholder} type={show ? 'text' : 'password'} value={value} autoComplete={autoComplete} onChange={(e) => onChange(e.target.value)} />
      <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-mute hover:text-ink" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>
        {show ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </div>
  )
}

const SetupNotice = () => (
  <div role="status" className="mb-4 rounded-xl border border-warn/40 bg-warn/10 px-3 py-2.5 text-sm text-ink">
    <strong>Backend not connected.</strong> This build has no Supabase settings, so accounts can’t be created yet. Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> (see <code>.env.example</code>) and rebuild.
  </div>
)

const ErrorBox = ({ msg }: { msg: string }) => (
  <div role="alert" className="mb-4 flex items-start gap-2 rounded-xl border border-bad/30 bg-bad/10 px-3 py-2.5 text-sm text-bad">
    <AlertCircle size={16} className="mt-0.5 shrink-0" /> {msg}
  </div>
)

export function Login() {
  const session = useStore((s) => s.session)
  const ready = useAuth((a) => a.ready)
  const loc = useLocation() as { state?: { from?: string } }
  const [email, setEmail] = useState('')
  const [p, setP] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  // After a successful sign-in the auth listener loads the profile and sets `session`, which redirects here.
  if (ready && session) return <Navigate to={loc.state?.from ?? '/'} replace />
  return (
    <Split title="Welcome to" sub="Sign in to continue your journey">
      {!backendReady && <SetupNotice />}
      {err && <ErrorBox msg={err} />}
      <form
        className="space-y-3.5"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault()
          setErr('')
          setBusy(true)
          const r = await signInWithEmail(email, p)
          setBusy(false)
          if (r) setErr(r)
        }}
      >
        <IconInput icon={<Mail size={17} />} aria-label="Email" placeholder="Email" type="email" inputMode="email" value={email} autoComplete="email" onChange={(e) => setEmail(e.target.value)} autoFocus />
        <PasswordInput value={p} onChange={setP} autoComplete="current-password" />
        <div className="flex items-center justify-end text-sm">
          <Link to="/forgot-password" className="font-medium text-ink hover:underline">Forgot password?</Link>
        </div>
        <button className="btn btn-dark h-12 w-full !rounded-xl" disabled={busy || !backendReady}>{busy ? <Loader2 size={17} className="animate-spin" /> : <>Sign In <ArrowRight size={17} /></>}</button>
      </form>
      <div className="my-5 flex items-center gap-3 text-xs text-mute"><span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" /></div>
      <Link to="/register" className="btn btn-ghost h-12 w-full !rounded-xl !border-ink/60 font-semibold">Create New Account</Link>
    </Split>
  )
}

export function Register() {
  const session = useStore((s) => s.session)
  const ready = useAuth((a) => a.ready)
  const [email, setEmail] = useState('')
  const [u, setU] = useState('')
  const [name, setName] = useState('')
  const [p, setP] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [sentTo, setSentTo] = useState('')
  if (ready && session) return <Navigate to="/profile" replace />
  if (sentTo) {
    return (
      <Split title="Almost there" sub="Confirm your email to finish">
        <div className="rounded-xl border border-line bg-surface p-5 text-sm">
          <MailCheck size={28} className="mb-2 text-accent" />
          <p>We sent a confirmation link to <strong>{sentTo}</strong>. Open it on this device, then sign in.</p>
        </div>
        <Link to="/login" className="btn btn-dark mt-5 h-12 w-full !rounded-xl">Go to sign in <ArrowRight size={17} /></Link>
      </Split>
    )
  }
  return (
    <Split title="Join" sub="Create your rider identity">
      {!backendReady && <SetupNotice />}
      {err && <ErrorBox msg={err} />}
      <form
        className="space-y-3.5"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault()
          setErr('')
          setBusy(true)
          const r = await signUp({ email, password: p, username: u, displayName: name })
          setBusy(false)
          if (!r.ok) return setErr(r.error)
          if (r.needsConfirmation) setSentTo(email.trim())
        }}
      >
        <IconInput icon={<User size={17} />} aria-label="Display name" placeholder="Display name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} autoFocus />
        <IconInput icon={<span className="text-base font-semibold">@</span>} aria-label="Username" placeholder="Username (letters, numbers, . or _)" value={u} autoComplete="username" autoCapitalize="none" maxLength={20} onChange={(e) => setU(e.target.value.toLowerCase())} />
        <IconInput icon={<Mail size={17} />} aria-label="Email" placeholder="Email" type="email" inputMode="email" value={email} autoComplete="email" onChange={(e) => setEmail(e.target.value)} />
        <PasswordInput value={p} onChange={setP} autoComplete="new-password" placeholder="Password (8+ characters)" />
        <button className="btn btn-dark h-12 w-full !rounded-xl" disabled={busy || !backendReady}>{busy ? <Loader2 size={17} className="animate-spin" /> : <>Create account <ArrowRight size={17} /></>}</button>
      </form>
      <p className="mt-5 text-center text-sm text-mute">Already riding with us? <Link to="/login" className="font-semibold text-ink hover:underline">Sign in</Link></p>
    </Split>
  )
}

export function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [sentTo, setSentTo] = useState('')
  if (sentTo) {
    return (
      <Split title="Check your email" sub="Reset your password">
        <div className="rounded-xl border border-line bg-surface p-5 text-sm">
          <MailCheck size={28} className="mb-2 text-accent" />
          <p>If <strong>{sentTo}</strong> has a BikerSpot account, we’ve sent it a link to choose a new password. It can take a minute; check spam too.</p>
          <p className="mt-2 text-mute">The link works once and expires after an hour.</p>
        </div>
        <Link to="/login" className="btn btn-dark mt-5 h-12 w-full !rounded-xl">Back to sign in <ArrowRight size={17} /></Link>
      </Split>
    )
  }
  return (
    <Split title="Forgot your password?" sub="We’ll email you a link to choose a new one">
      {!backendReady && <SetupNotice />}
      {err && <ErrorBox msg={err} />}
      <form
        className="space-y-3.5"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault()
          setErr('')
          setBusy(true)
          const r = await requestPasswordReset(email)
          setBusy(false)
          if (r) setErr(r)
          else setSentTo(email.trim())
        }}
      >
        <IconInput icon={<Mail size={17} />} aria-label="Email" placeholder="Email you signed up with" type="email" inputMode="email" value={email} autoComplete="email" onChange={(e) => setEmail(e.target.value)} autoFocus />
        <button className="btn btn-dark h-12 w-full !rounded-xl" disabled={busy || !backendReady}>{busy ? <Loader2 size={17} className="animate-spin" /> : <>Send reset link <ArrowRight size={17} /></>}</button>
      </form>
      <p className="mt-5 text-center text-sm text-mute">Remembered it? <Link to="/login" className="font-semibold text-ink hover:underline">Sign in</Link></p>
    </Split>
  )
}

export function ResetPassword() {
  const ready = useAuth((a) => a.ready)
  const recovery = useAuth((a) => a.recovery)
  const session = useStore((s) => s.session)
  const say = useStore((s) => s.say)
  const nav = useNavigate()
  const [p, setP] = useState('')
  const [p2, setP2] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const linkError = resetLinkError()

  // The reset link signs the rider in; until that has happened there is nothing to update.
  if (!linkError && (!ready || (recovery && !session))) {
    return <Split title="Reset password" sub="Checking your link…"><div className="grid place-items-center py-6" role="status"><Loader2 size={26} className="animate-spin text-accent" /></div></Split>
  }
  if (linkError || !session) {
    return (
      <Split title="Link not valid" sub="Reset your password">
        <ErrorBox msg={linkError ?? 'Open the link from your reset email on this device, or request a new one.'} />
        <Link to="/forgot-password" className="btn btn-dark h-12 w-full !rounded-xl">Send a new link <ArrowRight size={17} /></Link>
      </Split>
    )
  }
  return (
    <Split title="Choose a new password" sub={`For @${session}`}>
      {err && <ErrorBox msg={err} />}
      <form
        className="space-y-3.5"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault()
          if (p !== p2) return setErr('The two passwords don’t match.')
          setErr('')
          setBusy(true)
          const r = await setNewPassword(p)
          setBusy(false)
          if (r) return setErr(r)
          say('Password changed. You’re signed in.')
          nav('/', { replace: true })
        }}
      >
        <PasswordInput value={p} onChange={setP} autoComplete="new-password" placeholder="New password (8+ characters)" />
        <PasswordInput value={p2} onChange={setP2} autoComplete="new-password" placeholder="Repeat new password" label="Repeat new password" />
        <button className="btn btn-dark h-12 w-full !rounded-xl" disabled={busy}>{busy ? <Loader2 size={17} className="animate-spin" /> : <><KeyRound size={17} /> Save new password</>}</button>
      </form>
      <p className="mt-4 flex items-center gap-1.5 text-xs text-mute"><CheckCircle2 size={13} /> Other devices stay signed in until their session ends.</p>
    </Split>
  )
}
