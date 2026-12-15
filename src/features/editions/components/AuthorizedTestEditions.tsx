import { useEffect, useState } from 'react'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { discoverDashboardEditions } from '@/features/participant/services/dashboardEditionDiscovery'
import { LinkButton } from '@/shared/ui/LinkButton'
import type { Edition } from '../types/edition'

export function AuthorizedTestEditions() {
  const { session } = useAuth()
  const uid = session.status === 'AUTHENTICATED' ? session.firebaseUser.uid : null
  return uid ? <TesterEditions key={uid} /> : null
}

function TesterEditions() {
  const [editions, setEditions] = useState<Edition[]>([])
  useEffect(() => {
    let active = true
    void discoverDashboardEditions().then(result => {
      if (active) setEditions(result.editions.filter(edition => edition.isTest === true && !edition.isPublic))
    }).catch(() => { if (active) setEditions([]) })
    return () => { active = false }
  }, [])
  if (!editions.length) return null
  return <section aria-label="Authorized test editions" className="rounded-panel border border-primary/20 bg-surface p-5 text-text-primary sm:p-7">
    <div className="mb-4"><p className="text-xs font-bold uppercase tracking-widest text-action">Tester access</p><h2 className="mt-1 text-xl font-bold">Your test editions</h2><p className="mt-1 text-sm text-text-secondary">Private environments for authorized festival testing.</p></div>
    <div className="grid gap-3 lg:grid-cols-2">{editions.map(edition => <article key={edition.id} className="rounded-xl border border-border p-4"><p className="text-xs font-bold uppercase tracking-wide text-primary">Test edition</p><h3 className="mt-2 text-lg font-bold">{edition.name}</h3><div className="mt-3 flex flex-wrap gap-2"><LinkButton to={'/editions/'+encodeURIComponent(edition.id)+'/events'}>Explore Events</LinkButton><LinkButton variant="secondary" to={'/participant?edition='+encodeURIComponent(edition.id)}>My Dashboard</LinkButton></div></article>)}</div>
  </section>
}
