import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { publicEditionService } from '@/features/editions/services/publicEditionServiceInstance'
import type { Edition } from '@/features/editions/types/edition'
import { Alert } from '@/shared/ui/Alert'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'
import { Panel } from '@/shared/ui/Panel'
import { eventService } from '../services/eventServiceInstance'
import { eventRegistrationMessage, formatEventDateRange } from '../services/eventPresentation'
import type { FestivalEvent } from '../types/event'

interface PublicEventListPageProps {
  editionReader?: { getById(id: string): Promise<Edition | null> }
  eventReader?: { listPublished(editionId: string): Promise<FestivalEvent[]> }
}

export function PublicEventListPage({ editionReader = publicEditionService, eventReader = eventService }: PublicEventListPageProps = {}) {
  const { editionId = '' } = useParams(); const [edition, setEdition] = useState<Edition | null>(null); const [events, setEvents] = useState<FestivalEvent[]>([]); const [filter, setFilter] = useState('ALL'); const [state, setState] = useState<'LOADING' | 'READY' | 'NOT_FOUND' | 'ERROR'>('LOADING')
  useEffect(() => { let active = true; void editionReader.getById(editionId).then(async (item) => { if (!active) return; if (!item) { setState('NOT_FOUND'); return } const eventItems = await eventReader.listPublished(editionId); if (active) { setEdition(item); setEvents(eventItems.sort((a, b) => (a.startsAt?.getTime() ?? Number.MAX_SAFE_INTEGER) - (b.startsAt?.getTime() ?? Number.MAX_SAFE_INTEGER))); setState('READY') } }).catch(() => active && setState('ERROR')); return () => { active = false } }, [editionId, editionReader, eventReader])
  const categories = useMemo(() => ['ALL', ...new Set(events.map((item) => item.category))], [events]); const visible = filter === 'ALL' ? events : events.filter((item) => item.category === filter)
  if (state === 'LOADING') return <Panel className="p-10"><LoadingIndicator label="Loading event catalog" /></Panel>
  if (state === 'NOT_FOUND') return <Alert tone="info">This public edition is unavailable or does not exist.</Alert>
  if (state === 'ERROR' || !edition) return <Alert tone="error">The event catalog could not be loaded.</Alert>
  return <div className="space-y-8"><header><Link to={`/editions/${editionId}`} className="text-sm font-bold text-primary">← {edition.name}</Link><p className="mt-6 text-xs font-bold uppercase tracking-[0.22em] text-action">Festival program</p><h1 className="mt-2 text-4xl font-bold tracking-tight text-text-primary">Published events</h1><p className="mt-3 max-w-2xl text-text-secondary">Explore the edition program. Registration availability follows both edition lifecycle and each event window.</p></header>
    {events.length > 0 && <div className="flex flex-wrap gap-2" aria-label="Filter events by category">{categories.map((category) => <button key={category} type="button" aria-pressed={filter === category} onClick={() => setFilter(category)} className={`min-h-11 rounded-full border px-4 text-sm font-semibold ${filter === category ? 'border-primary bg-primary text-white' : 'border-border bg-surface text-text-secondary'}`}>{category === 'ALL' ? 'All events' : category}</button>)}</div>}
    {events.length === 0 ? <Panel className="p-10 text-center"><h2 className="text-xl font-bold">Program coming soon</h2><p className="mt-2 text-sm text-text-secondary">No events have been published for this edition.</p></Panel> : <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{visible.map((item) => <article key={item.id}><Panel className="flex h-full flex-col p-6"><div className="flex flex-wrap gap-2 text-xs font-bold uppercase tracking-wide text-action"><span>{item.category}</span><span aria-hidden="true">·</span><span>{item.type === 'GROUP' ? 'Group' : 'Individual'}</span><span aria-hidden="true">·</span><span>{item.mode}</span></div><h2 className="mt-4 text-2xl font-bold text-text-primary">{item.name}</h2><p className="mt-3 line-clamp-3 text-sm leading-6 text-text-secondary">{item.description}</p><p className="mt-5 text-sm font-semibold text-text-primary">{formatEventDateRange(item.startsAt, item.endsAt)}</p><p className="mt-2 text-xs font-semibold text-info">{eventRegistrationMessage(edition, item)}</p><Link to={`/editions/${editionId}/events/${item.id}`} className="mt-6 inline-flex min-h-11 items-center font-bold text-primary">View event →</Link></Panel></article>)}</div>}
  </div>
}
