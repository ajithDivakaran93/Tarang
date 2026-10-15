import { useAuth } from '@/features/auth/hooks/useAuth'
import { Link } from 'react-router-dom'
import { Button } from '@/shared/ui/Button'
import { Panel } from '@/shared/ui/Panel'
import { StatusBadge } from '@/shared/ui/StatusBadge'

export function ParticipantHomePage() {
  const { session, logout } = useAuth()
  if (session.status !== 'AUTHENTICATED') return null

  return (
    <div className="space-y-6 sm:space-y-8">
      <section className="motion-enter relative overflow-hidden rounded-panel bg-primary px-6 py-8 text-text-on-primary shadow-panel sm:px-9 sm:py-10 lg:px-12">
        <div aria-hidden="true" className="absolute -right-20 -top-24 h-72 w-72 rounded-full border-[48px] border-white/5" />
        <div aria-hidden="true" className="absolute bottom-0 right-[18%] h-1.5 w-20 rounded-full bg-accent" />
        <div className="relative max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-white/65">Participant workspace</p>
          <h1 className="mt-3 text-3xl font-bold tracking-[-0.025em] sm:text-4xl">Welcome, {session.globalUser.fullName}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-white/72 sm:text-base">Your global Tarang profile is ready. You can now discover public editions and review registration availability.</p>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <Panel className="p-6 sm:p-7">
          <div className="flex items-center justify-between gap-4">
            <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Global identity</p><h2 className="mt-2 text-xl font-bold">Profile details</h2></div>
            <StatusBadge tone="success">● Active</StatusBadge>
          </div>
          <dl className="mt-6 divide-y divide-border border-y border-border">
            <div className="py-4"><dt className="text-xs font-semibold uppercase tracking-wide text-text-secondary">Verified mobile</dt><dd className="mt-1 font-semibold text-text-primary">{session.globalUser.mobileE164}</dd></div>
            <div className="py-4"><dt className="text-xs font-semibold uppercase tracking-wide text-text-secondary">Email</dt><dd className="mt-1 text-text-primary">{session.globalUser.email ?? 'Not provided'}</dd></div>
          </dl>
          <Button type="button" variant="secondary" onClick={() => void logout()} className="mt-6 w-full sm:w-auto">Sign out</Button>
        </Panel>

        <Panel className="relative overflow-hidden p-6 sm:p-8">
          <div aria-hidden="true" className="absolute right-0 top-0 h-1 w-28 bg-accent" />
          <div className="flex h-full min-h-64 flex-col items-start justify-center">
            <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/8 text-xl text-primary">✦</span>
            <h2 className="mt-5 text-2xl font-bold tracking-tight">Discover a Tarang edition</h2>
            <p className="mt-3 max-w-xl text-sm leading-6 text-text-secondary">Browse public editions to see festival dates and whether participant registration is open. Company selection remains a reviewed next step.</p>
            <Link to="/editions" className="mt-6 inline-flex min-h-12 items-center justify-center rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-text-on-primary shadow-lift transition-colors hover:bg-primary-hover">Explore editions</Link>
          </div>
        </Panel>
      </div>
    </div>
  )
}
