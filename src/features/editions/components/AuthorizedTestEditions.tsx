import { useEffect, useState } from 'react'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { discoverDashboardEditions } from '@/features/participant/services/dashboardEditionDiscovery'
import { LinkButton } from '@/shared/ui/LinkButton'
import type { Edition } from '../types/edition'

export function AuthorizedTestEditions({ surface = 'light' }: { surface?: 'light' | 'dark' }) {
  const { session } = useAuth()
  const uid = session.status === 'AUTHENTICATED' ? session.firebaseUser.uid : null
  return uid ? <TesterEditions key={uid} surface={surface} /> : null
}

function TesterEditions({ surface }: { surface: 'light' | 'dark' }) {
  const [editions, setEditions] = useState<Edition[]>([])
  useEffect(() => {
    let active = true
    void discoverDashboardEditions().then(result => {
      if (active) setEditions(result.editions.filter(edition => edition.isTest === true && !edition.isPublic))
    }).catch(() => { if (active) setEditions([]) })
    return () => { active = false }
  }, [])
  if (!editions.length) return null
  if (surface === 'dark') return <section aria-label="Authorized test editions" className="rounded-xl border border-white/15 bg-public-purple/60 p-4 sm:p-6">
    <h2 className="text-lg font-bold text-white">Your test editions</h2>
    <div className="mt-3 divide-y divide-white/15">{editions.map(edition => <article key={edition.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
      <div className="min-w-0"><p className="text-xs font-bold text-festival-cyan">Test edition</p><h3 className="mt-1 break-words text-lg font-bold text-white">{edition.name}</h3></div>
      <div className="flex flex-wrap gap-2"><LinkButton to={'/editions/'+encodeURIComponent(edition.id)+'/events'}>Explore Events</LinkButton><LinkButton variant="inverse" to={'/participant?edition='+encodeURIComponent(edition.id)}>My Dashboard</LinkButton></div>
    </article>)}</div>
  </section>
  return <section aria-label="Authorized test editions" className="rounded-panel border border-primary/20 bg-surface p-4 text-text-primary sm:p-5">
    <div className="mb-4"><h2 className="mt-1 text-xl font-bold">Your test editions</h2></div>
    <div className="grid gap-3 lg:grid-cols-2">{editions.map(edition => <article key={edition.id} className="rounded-xl border border-border p-4"><p className="text-xs font-bold uppercase tracking-wide text-primary">Test edition</p><h3 className="mt-2 text-lg font-bold">{edition.name}</h3><div className="mt-3 flex flex-wrap gap-2"><LinkButton to={'/editions/'+encodeURIComponent(edition.id)+'/events'}>Explore Events</LinkButton><LinkButton variant="secondary" to={'/participant?edition='+encodeURIComponent(edition.id)}>My Dashboard</LinkButton></div></article>)}</div>
  </section>
}
