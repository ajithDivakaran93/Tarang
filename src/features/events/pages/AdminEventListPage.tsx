import { adminRegistrationPath } from '@/features/admin/services/adminRegistrationRoutes'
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
  const { editionId = '' } = useParams()
  return <EditionEvents key={editionId} editionId={editionId} />
}

function EditionEvents({ editionId }: { editionId: string }) {
  const notify = useToast()
  const [events, setEvents] = useState<FestivalEvent[]>([]); const [state, setState] = useState<'LOADING' | 'READY' | 'ERROR'>('LOADING')
  const [revision, setRevision] = useState(0)
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [showImport, setShowImport] = useState(false)
  const [importBusy, setImportBusy] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [confirmPublish, setConfirmPublish] = useState(false)
  const [publishResults, setPublishResults] = useState<EventPublishResult[]>([])
  const [publishError, setPublishError] = useState('')
  const categories = [...new Set(events.map((item) => item.category))].sort()
  const visible = events.filter((item) => (!category || item.category === category) && (!status || item.status === status) && (item.name + ' ' + item.code).toLowerCase().includes(search.trim().toLowerCase()))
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
  return <div className="space-y-3">
    <header className="flex flex-wrap items-center justify-between gap-2"><div><h1 className="text-2xl sm:text-3xl font-bold text-text-primary">Events</h1></div><Link to={`/admin/editions/${editionId}/events/new`} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-action px-3 py-2 text-sm font-semibold text-white">Create event</Link></header>
    <div className="grid grid-cols-2 items-end gap-2 sm:flex sm:flex-wrap">
      <label className="col-span-2 w-full min-w-0 text-sm font-semibold sm:flex-1">Search events<input type="search" value={search} disabled={publishing} onChange={e => { setSearch(e.target.value); setSelected([]); setConfirmPublish(false) }} placeholder="Event name or code" className="mt-1 block min-h-11 w-full rounded-xl border border-border bg-surface px-3" /></label>
      <label className="min-w-0 w-full text-sm font-semibold sm:w-auto">Category <select className="block min-h-11 w-full rounded-xl border border-border bg-surface p-2" value={category} onChange={(event) => { setCategory(event.target.value); setSelected([]); setConfirmPublish(false) }} disabled={publishing}><option value="">All categories</option>{categories.map((item) => <option key={item}>{item}</option>)}</select></label><label className="min-w-0 text-sm font-semibold">Status<select className="block min-h-11 w-full rounded-lg border border-border bg-surface p-2" value={status} disabled={publishing} onChange={e => {setStatus(e.target.value);setSelected([]);setConfirmPublish(false)}}><option value="">All statuses</option><option value="DRAFT">Draft</option><option value="PUBLISHED">Published</option></select></label>
    </div>
    <details className="rounded-lg border border-border bg-surface px-3"><summary className="min-h-11 cursor-pointer py-2.5 text-sm font-semibold text-primary">Event tools</summary><div className="flex flex-wrap gap-2 pb-2"><Button variant="secondary" disabled={publishing || importBusy} onClick={() => setShowImport(value => !value)}>{showImport ? 'Hide import' : 'Import CSV'}</Button><Button variant="secondary" disabled={state !== 'READY' || !events.length || publishing || importBusy} onClick={exportEvents}>Export all CSV</Button></div><details><summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-primary">Participant eligibility</summary><ParticipantEligibilityAdmin key={editionId} editionId={editionId} /></details>
    {state === 'READY' && <details><summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-primary">Shared company quotas</summary><SharedQuotaAdmin key={editionId} editionId={editionId} events={events} /></details>}
    {showImport && <BulkEventImport key={editionId} editionId={editionId} onImported={refresh} onBusyChange={setImportBusy} />}</details>
    {selected.length > 0 && <Panel className="space-y-3 p-4"><p className="text-sm">{selected.length} drafts selected. Publication is irreversible through the ordinary admin UI; registration-ready drafts can be published before operational details are finalized.</p><p className="text-sm">{selectedEvents.length - blocked.length} registration-ready · {blocked.length} blocked by event validation</p>{blocked.map((item) => <p key={item.id} className="text-sm text-danger">{item.name}: {Object.values(validateEventInput(item, true)).join(" ")}</p>)}<label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={publishing || importBusy || blocked.length > 0} checked={confirmPublish} onChange={(event) => setConfirmPublish(event.target.checked)} />I reviewed these drafts and confirm publication.</label><Button disabled={!confirmPublish || publishing || importBusy || blocked.length > 0} onClick={() => void publishSelected()}>Publish selected drafts</Button></Panel>}
    {publishError && <Alert tone="error">{publishError}</Alert>}
    {publishResults.length > 0 && <Panel className="space-y-2 p-4"><p className="font-semibold">Publication results</p>{publishResults.map((item) => <p key={item.eventId} className="text-sm">{events.find((event) => event.id === item.eventId)?.name ?? item.eventId}: {item.status} — {item.message}</p>)}</Panel>}
    {state === 'LOADING' && <Panel className="p-8"><LoadingIndicator label="Loading events" /></Panel>}
    {state === 'ERROR' && <Alert tone="error">Unable to load events. Confirm admin authorization and refresh.</Alert>}
    {state === 'READY' && events.length === 0 && <Panel className="p-10 text-center"><h2 className="text-xl font-bold">No events configured</h2><p className="mt-2 text-sm text-text-secondary">Create a draft event, complete its operational configuration, preview it and publish it during edition configuration.</p></Panel>}
    {state === 'READY' && events.length > 0 && visible.length === 0 && <Panel className="p-5 text-sm text-text-secondary">No events match the selected filters.</Panel>}
    {state === 'READY' && visible.length > 0 && <Panel className="overflow-hidden"><div className="overflow-x-auto"><table role="table" className="admin-responsive-table admin-event-table w-full min-w-[0] text-left text-sm"><thead role="rowgroup" className="border-b border-border bg-background/70 text-xs uppercase tracking-wide text-text-secondary"><tr role="row"><th role="columnheader" scope="col" className="px-5 py-4"><span className="sr-only">Select draft</span></th><th role="columnheader" scope="col" className="px-5 py-4">Event</th><th role="columnheader" scope="col" className="px-5 py-4">Format</th><th role="columnheader" scope="col" className="px-5 py-4">Schedule</th><th role="columnheader" scope="col" className="px-5 py-4">Status</th><th role="columnheader" scope="col" className="px-5 py-4 text-right">Action</th></tr></thead><tbody role="rowgroup" className="divide-y divide-border">{visible.map((item) => <tr role="row" key={item.id}><td role="cell" data-label="Select draft" className="px-5 py-4">{item.status === 'DRAFT' && <label className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center"><input type="checkbox" aria-label={'Select ' + item.name} disabled={publishing || importBusy} checked={selected.includes(item.id)} onChange={(event) => { setConfirmPublish(false); setSelected((current) => event.target.checked ? [...current, item.id] : current.filter((id) => id !== item.id)) }} /></label>}</td><td role="cell" data-label="Event" className="px-5 py-4"><p className="font-bold text-text-primary">{item.name}</p><p className="mt-1 text-xs text-text-secondary">{item.category} · {item.code}</p></td><td role="cell" data-label="Format" className="px-5 py-4 text-text-secondary">{item.type === 'GROUP' ? 'Group' : 'Individual'} · {item.mode}</td><td role="cell" data-label="Schedule" className="px-5 py-4 text-text-secondary">{formatEventDateRange(item.startsAt, item.endsAt)}</td><td role="cell" data-label="Status" className="px-5 py-4"><EventStatusBadge status={item.status} /><p className="mt-1 text-xs text-text-secondary">{Object.keys(validateEventExecution(item)).length ? 'Operational details pending' : 'Execution details complete'}</p></td><td role="cell" data-label="Action" className="px-5 py-4 text-right"><Link className="inline-flex min-h-11 items-center rounded-lg px-3 font-semibold text-primary hover:bg-background" to={`/admin/editions/${editionId}/events/${item.id}`}>Manage</Link><Link aria-label={'View registrations for '+item.name} className="inline-flex min-h-11 items-center rounded-lg px-3 font-semibold text-primary hover:bg-background" to={adminRegistrationPath(editionId, item.id)}>Registrations</Link></td></tr>)}</tbody></table></div></Panel>}
  </div>
}
