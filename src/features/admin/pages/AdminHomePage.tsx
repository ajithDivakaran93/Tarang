import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { editionService } from '@/features/editions/services/editionServiceInstance'
import type { Edition } from '@/features/editions/types/edition'
import { EditionStatusBadge } from '@/features/editions/components/EditionStatusBadge'
import { Panel } from '@/shared/ui/Panel'
import { Alert } from '@/shared/ui/Alert'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'

export function AdminHomePage() {
  const [editions, setEditions] = useState<Edition[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  useEffect(() => {
    let active = true
    void editionService.list().then(items => { if (active) { setEditions(items); setState('ready') } }).catch(() => { if (active) setState('error') })
    return () => { active = false }
  }, [])
  const current = editions.filter(edition => edition.status !== 'ARCHIVED' && edition.status !== 'COMPLETED')
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Festival administration</h1>
        <p className="mt-2 text-sm text-text-secondary">Overview of your festival editions.</p>
      </header>
      {state === 'loading' && <LoadingIndicator label="Loading festival overview" />}
      {state === 'error' && <Alert tone="error">Unable to load editions. Use Editions to try again.</Alert>}
      {state === 'ready' && <>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:gap-5">
          {[['Total editions', editions.length], ['Current editions', current.length], ['Registration open', editions.filter(e => e.status === 'REGISTRATION_OPEN').length]].map(([title, value]) =>
            <Panel key={title} className="p-4 lg:p-6"><p className="text-xs font-semibold text-text-secondary lg:text-sm">{title}</p><p className="mt-2 text-2xl font-bold tabular-nums text-primary lg:text-4xl">{value}</p></Panel>)}
        </div>
        <Panel className="divide-y divide-border p-4 sm:p-5 lg:p-6">
          <h2 className="pb-3 text-lg font-bold">Current editions</h2>
          {!current.length && <p className="py-4 text-sm text-text-secondary">No current editions. Create or review editions in the Editions section.</p>}
          {current.map(edition => <Link key={edition.id} to={'/admin/editions/' + encodeURIComponent(edition.id)} className="flex min-h-16 flex-wrap items-center justify-between gap-2 rounded-lg py-3 hover:bg-background lg:px-3 lg:py-4">
            <div className="min-w-0"><p className="font-bold text-primary">{edition.name}</p><p className="text-xs text-text-secondary">{edition.code}{edition.isTest ? ' · Test edition' : ''}</p></div>
            <EditionStatusBadge status={edition.status} />
          </Link>)}
        </Panel>
      </>}
    </div>
  )
}
