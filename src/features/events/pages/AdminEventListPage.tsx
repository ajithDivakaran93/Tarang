import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Alert } from '@/shared/ui/Alert'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'
import { Panel } from '@/shared/ui/Panel'
import { EventStatusBadge } from '../components/EventStatusBadge'
import { eventService } from '../services/eventServiceInstance'
import { formatEventDateRange } from '../services/eventPresentation'
import type { FestivalEvent } from '../types/event'

export function AdminEventListPage() {
  const { editionId = '' } = useParams(); const [events, setEvents] = useState<FestivalEvent[]>([]); const [state, setState] = useState<'LOADING' | 'READY' | 'ERROR'>('LOADING')
  useEffect(() => { let active = true; void eventService.listForAdmin(editionId).then((items) => { if (active) { setEvents(items.sort((a, b) => a.name.localeCompare(b.name))); setState('READY') } }).catch(() => active && setState('ERROR')); return () => { active = false } }, [editionId])
  return <div className="space-y-6">
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><Link to={`/admin/editions/${editionId}`} className="text-sm font-semibold text-primary">← Edition</Link><h1 className="mt-3 text-3xl font-bold text-text-primary">Event builder</h1><p className="mt-2 text-sm text-text-secondary">Edition-scoped drafts, publication validation and immutable published configuration.</p></div><Link to={`/admin/editions/${editionId}/events/new`} className="inline-flex min-h-12 items-center justify-center rounded-xl bg-action px-5 py-3 text-sm font-semibold text-white">Create event</Link></header>
    {state === 'LOADING' && <Panel className="p-8"><LoadingIndicator label="Loading events" /></Panel>}
    {state === 'ERROR' && <Alert tone="error">Unable to load events. Confirm admin authorization and refresh.</Alert>}
    {state === 'READY' && events.length === 0 && <Panel className="p-10 text-center"><h2 className="text-xl font-bold">No events configured</h2><p className="mt-2 text-sm text-text-secondary">Create a draft event, complete its operational configuration, preview it and publish it during edition configuration.</p></Panel>}
    {state === 'READY' && events.length > 0 && <Panel className="overflow-hidden"><div className="overflow-x-auto"><table className="w-full min-w-[52rem] text-left text-sm"><thead className="border-b border-border bg-background/70 text-xs uppercase tracking-wide text-text-secondary"><tr><th className="px-5 py-4">Event</th><th className="px-5 py-4">Format</th><th className="px-5 py-4">Schedule</th><th className="px-5 py-4">Status</th><th className="px-5 py-4 text-right">Action</th></tr></thead><tbody className="divide-y divide-border">{events.map((item) => <tr key={item.id}><td className="px-5 py-4"><p className="font-bold text-text-primary">{item.name}</p><p className="mt-1 text-xs text-text-secondary">{item.category} · {item.code}</p></td><td className="px-5 py-4 text-text-secondary">{item.type === 'GROUP' ? 'Group' : 'Individual'} · {item.mode}</td><td className="px-5 py-4 text-text-secondary">{formatEventDateRange(item.startsAt, item.endsAt)}</td><td className="px-5 py-4"><EventStatusBadge status={item.status} /></td><td className="px-5 py-4 text-right"><Link className="font-semibold text-primary" to={`/admin/editions/${editionId}/events/${item.id}`}>Manage</Link></td></tr>)}</tbody></table></div></Panel>}
  </div>
}
