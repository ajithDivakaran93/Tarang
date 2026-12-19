import { useToast } from '@/shared/ui/toastContext'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Alert } from '@/shared/ui/Alert'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'
import { Panel } from '@/shared/ui/Panel'
import { Button } from '@/shared/ui/Button'
import { serializeEventCsv } from '../services/eventCsv'
import { ParticipantEligibilityAdmin } from '../components/ParticipantEligibilityAdmin'
import { SharedQuotaAdmin } from '../components/SharedQuotaAdmin'
import { BulkEventImport } from '../components/BulkEventImport'
import { bulkPublishEvents, type EventPublishResult } from '../services/bulkEventService'
import { EventStatusBadge } from '../components/EventStatusBadge'
import { eventService } from '../services/eventServiceInstance'
import { validateEventInput, validateEventExecution } from '../services/eventValidation'
import { formatEventDateRange } from '../services/eventPresentation'
import type { FestivalEvent } from '../types/event'

export function AdminEventListPage() {
  const notify = useToast()
  const { editionId = '' } = useParams(); const [events, setEvents] = useState<FestivalEvent[]>([]); const [state, setState] = useState<'LOADING' | 'READY' | 'ERROR'>('LOADING')
  const [revision, setRevision] = useState(0)
  const [category, setCategory] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [showImport, setShowImport] = useState(false)
  const [importBusy, setImportBusy] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [confirmPublish, setConfirmPublish] = useState(false)
  const [publishResults, setPublishResults] = useState<EventPublishResult[]>([])
  const [publishError, setPublishError] = useState('')
  const categories = [...new Set(events.map((item) => item.category))].sort()
  const visible = events.filter((item) => !category || item.category === category)
  const selectedEvents = events.filter((item) => selected.includes(item.id))
  const blocked = selectedEvents.filter((item) => Object.keys(validateEventInput(item, true)).length > 0)
  const refresh = () => setRevision((value) => value + 1)
  function exportEvents() {
    try {
      setPublishError('')
      const csv = serializeEventCsv(events)
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
      const link = document.createElement('a'); link.href = url; link.download = 'tarang-events-' + editionId + '.csv'; link.click(); URL.revokeObjectURL(url)
    } catch (error) { notify('error', error instanceof Error ? error.message : 'Unable to export events.') }
  }
  async function publishSelected() {
    if (!confirmPublish || !selected.length || blocked.length || publishing || importBusy) return
    setPublishing(true); setConfirmPublish(false); setPublishResults([]); setPublishError('')
    const output: EventPublishResult[] = []
    try {
      for (let offset = 0; offset < selected.length; offset += 20) {
        output.push(...await bulkPublishEvents(editionId, selected.slice(offset, offset + 20)))
        setPublishResults([...output])
      }
      notify(output.some(item => item.status === 'FAILED') ? 'warning' : 'success', 'Publication processing complete. Review event results.')
    } catch { setPublishError('Publication interrupted. Refresh and review current statuses before retrying.') }
    finally { setPublishing(false); setSelected([]); refresh() }
  }
  useEffect(() => { let active = true; void eventService.listForAdmin(editionId).then((items) => { if (active) { setEvents(items.sort((a, b) => a.name.localeCompare(b.name))); setState('READY') } }).catch(() => active && setState('ERROR')); return () => { active = false } }, [editionId, revision])
  return <div className="space-y-6">
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><Link to={`/admin/editions/${editionId}`} className="text-sm font-semibold text-primary">← Edition</Link><h1 className="mt-3 text-3xl font-bold text-text-primary">Event builder</h1><p className="mt-2 text-sm text-text-secondary">Edition-scoped drafts, publication validation and protected registration settings and editable operational details.</p></div><Link to={`/admin/editions/${editionId}/events/new`} className="inline-flex min-h-12 items-center justify-center rounded-xl bg-action px-5 py-3 text-sm font-semibold text-white">Create event</Link></header>
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="secondary" disabled={publishing || importBusy} onClick={() => setShowImport((value) => !value)}>{showImport ? 'Hide import' : 'Bulk import events'}</Button>
      <Button variant="secondary" disabled={state !== 'READY' || !events.length || publishing || importBusy} onClick={exportEvents}>Export all events CSV</Button>
      <label className="text-sm">Category <select className="rounded-xl border border-border bg-surface p-2" value={category} onChange={(event) => { setCategory(event.target.value); setSelected([]); setConfirmPublish(false) }} disabled={publishing}><option value="">All categories</option>{categories.map((item) => <option key={item}>{item}</option>)}</select></label>
    </div>
    <details><summary className="cursor-pointer text-sm font-semibold text-primary">Manage participant competition eligibility</summary><ParticipantEligibilityAdmin key={editionId} editionId={editionId} /></details>
    {state === 'READY' && <details><summary className="cursor-pointer text-sm font-semibold text-primary">Manage shared company quotas</summary><SharedQuotaAdmin key={editionId} editionId={editionId} events={events} /></details>}
    {showImport && <BulkEventImport key={editionId} editionId={editionId} onImported={refresh} onBusyChange={setImportBusy} />}
    {selected.length > 0 && <Panel className="space-y-3 p-4"><p className="text-sm">{selected.length} drafts selected. Publication is irreversible through the ordinary admin UI; registration-ready drafts can be published before operational details are finalized.</p><p className="text-sm">{selectedEvents.length - blocked.length} registration-ready · {blocked.length} blocked by event validation</p>{blocked.map((item) => <p key={item.id} className="text-sm text-danger">{item.name}: {Object.values(validateEventInput(item, true)).join(" ")}</p>)}<label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={publishing || importBusy || blocked.length > 0} checked={confirmPublish} onChange={(event) => setConfirmPublish(event.target.checked)} />I reviewed these drafts and confirm publication.</label><Button disabled={!confirmPublish || publishing || importBusy || blocked.length > 0} onClick={() => void publishSelected()}>Publish selected drafts</Button></Panel>}
    {publishError && <Alert tone="error">{publishError}</Alert>}
    {publishResults.length > 0 && <Panel className="space-y-2 p-4"><p className="font-semibold">Publication results</p>{publishResults.map((item) => <p key={item.eventId} className="text-sm">{events.find((event) => event.id === item.eventId)?.name ?? item.eventId}: {item.status} — {item.message}</p>)}</Panel>}
    {state === 'LOADING' && <Panel className="p-8"><LoadingIndicator label="Loading events" /></Panel>}
    {state === 'ERROR' && <Alert tone="error">Unable to load events. Confirm admin authorization and refresh.</Alert>}
    {state === 'READY' && events.length === 0 && <Panel className="p-10 text-center"><h2 className="text-xl font-bold">No events configured</h2><p className="mt-2 text-sm text-text-secondary">Create a draft event, complete its operational configuration, preview it and publish it during edition configuration.</p></Panel>}
    {state === 'READY' && events.length > 0 && <Panel className="overflow-hidden"><div className="overflow-x-auto"><table className="w-full min-w-[52rem] text-left text-sm"><thead className="border-b border-border bg-background/70 text-xs uppercase tracking-wide text-text-secondary"><tr><th className="px-5 py-4"><span className="sr-only">Select draft</span></th><th className="px-5 py-4">Event</th><th className="px-5 py-4">Format</th><th className="px-5 py-4">Schedule</th><th className="px-5 py-4">Status</th><th className="px-5 py-4 text-right">Action</th></tr></thead><tbody className="divide-y divide-border">{visible.map((item) => <tr key={item.id}><td className="px-5 py-4">{item.status === 'DRAFT' && <input type="checkbox" aria-label={'Select ' + item.name} disabled={publishing || importBusy} checked={selected.includes(item.id)} onChange={(event) => { setConfirmPublish(false); setSelected((current) => event.target.checked ? [...current, item.id] : current.filter((id) => id !== item.id)) }} />}</td><td className="px-5 py-4"><p className="font-bold text-text-primary">{item.name}</p><p className="mt-1 text-xs text-text-secondary">{item.category} · {item.code}</p></td><td className="px-5 py-4 text-text-secondary">{item.type === 'GROUP' ? 'Group' : 'Individual'} · {item.mode}</td><td className="px-5 py-4 text-text-secondary">{formatEventDateRange(item.startsAt, item.endsAt)}</td><td className="px-5 py-4"><EventStatusBadge status={item.status} /><p className="mt-1 text-xs text-text-secondary">{Object.keys(validateEventExecution(item)).length ? 'Operational details pending' : 'Execution details complete'}</p></td><td className="px-5 py-4 text-right"><Link className="font-semibold text-primary" to={`/admin/editions/${editionId}/events/${item.id}`}>Manage</Link><Link aria-label={'View registrations for '+item.name} className="ml-3 inline-flex min-h-11 items-center font-semibold text-primary" to={'/admin/registrations?edition='+encodeURIComponent(editionId)+'&event='+encodeURIComponent(item.id)}>Registrations</Link></td></tr>)}</tbody></table></div></Panel>}
  </div>
}
