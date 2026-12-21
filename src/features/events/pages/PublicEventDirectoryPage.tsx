import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { publicEditionService } from '@/features/editions/services/publicEditionServiceInstance'
import { isBrowsableProgramme, type PublicEditionDiscovery } from '@/features/editions/services/PublicEditionService'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'
import { Panel } from '@/shared/ui/Panel'
import { PublicEventListPage } from './PublicEventListPage'
import { eventService } from '../services/eventServiceInstance'

export function PublicEventDirectoryPage({ editionReader = publicEditionService, eventReader = eventService }: {
  editionReader?: Pick<typeof publicEditionService, 'discover' | 'getById'>
  eventReader?: Pick<typeof eventService, 'listPublished'>
} = {}) {
  const [params, setParams] = useSearchParams()
  const [discovery, setDiscovery] = useState<PublicEditionDiscovery | null>(null)
  const [error, setError] = useState(false)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    setError(false)
    void editionReader.discover(true).then(result => { if (active) setDiscovery(result) }).catch(() => { if (active) setError(true) })
    return () => { active = false }
  }, [editionReader, revision])
  if (error) return <Panel className="p-6"><p role="alert">Festival editions could not be loaded.</p><button className="mt-2 min-h-11 font-bold text-primary underline" onClick={() => setRevision(value => value + 1)}>Try again</button></Panel>
  if (!discovery) return <Panel className="p-6"><LoadingIndicator label="Loading festival editions" /></Panel>
  const editions = discovery.editions.filter(isBrowsableProgramme)
  const selected = editions.find(item => item.id === params.get('edition'))
    ?? editions.find(item => !item.isTest && item.id === discovery.featuredEdition?.id)
    ?? editions.find(item => !item.isTest && item.status === 'REGISTRATION_OPEN')
    ?? editions.find(item => item.isTest)
    ?? editions[0]
  if (!selected) return <Panel className="p-6"><h1 className="text-2xl font-bold text-primary">Explore events</h1><p className="mt-2 text-text-secondary">Events will be announced soon.</p></Panel>
  return <div className="space-y-4">
    {editions.length > 1 && <label className="flex flex-wrap items-center gap-3 text-sm font-semibold text-text-primary">
      Festival edition
      <select value={selected.id} onChange={event => { const next = new URLSearchParams(); next.set('edition', event.target.value); const discipline = params.get('discipline'); if (discipline) next.set('discipline', discipline); setParams(next) }} className="min-h-11 min-w-0 max-w-full rounded-lg border border-border bg-surface px-3">
        {editions.map(item => <option key={item.id} value={item.id}>{item.branding.title ?? item.name}{item.isTest ? ' (Test edition)' : ''}</option>)}
      </select>
    </label>}
    <PublicEventListPage key={selected.id} editionIdOverride={selected.id} editionReader={editionReader} eventReader={eventReader} sharedExplorer />
  </div>
}
