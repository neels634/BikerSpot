// "Create your profile": shown once, right after a rider signs up (until they save or skip it).
import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { Wordmark } from '../components/Layout'
import { saveProfile, skipProfileSetup, useAuth } from '../backend/auth'
import { ProfileForm, useMyDetails } from '../profile/ProfileForm'
import { useStore } from '../store'

export default function WelcomePage() {
  const session = useStore((s) => s.session)
  const onboarded = useStore((s) => s.onboarded)
  const ready = useAuth((a) => a.ready)
  const initial = useMyDetails()
  const nav = useNavigate()
  const [skipping, setSkipping] = useState(false)

  if (!ready) return <div className="grid min-h-full place-items-center bg-bg" role="status" aria-label="Loading"><Loader2 size={28} className="animate-spin text-accent" /></div>
  if (!session) return <Navigate to="/login" replace />
  if (onboarded && !skipping) return <Navigate to="/profile" replace />

  return (
    <div className="min-h-full bg-bg px-4 pb-12 pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-6">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex items-center justify-between">
          <Wordmark />
          <span className="text-xs text-mute">@{session}</span>
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight">Create your profile</h1>
        <p className="mb-6 mt-1 text-mute">Tell other riders who you are. Everything here is public and you can change it any time from your profile.</p>
        <div className="card p-5 sm:p-6">
          <ProfileForm
            initial={initial}
            submitLabel="Save and continue"
            onSubmit={async (p) => {
              const failed = await saveProfile(p, { finishSetup: true })
              if (!failed) nav('/profile', { replace: true })
              return failed
            }}
            secondary={
              <button
                type="button"
                className="btn btn-ghost"
                disabled={skipping}
                onClick={async () => {
                  setSkipping(true)
                  await skipProfileSetup()
                  nav('/', { replace: true })
                }}
              >
                Skip for now
              </button>
            }
          />
        </div>
      </div>
    </div>
  )
}
