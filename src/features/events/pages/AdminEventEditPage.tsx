import { useToast } from '@/shared/ui/toastContext'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'
import { Panel } from '@/shared/ui/Panel'
import { EventForm } from '../components/EventForm'
import { EventStatusBadge } from '../components/EventStatusBadge'
import { EventValidationError } from '../services/EventService'
import { eventService } from '../services/eventServiceInstance'
import type { EventValidationErrors } from '../services/eventValidation'
import type { FestivalEvent, FestivalEventInput } from '../types/event'

export function AdminEventEditPage() {
  const notify = useToast()
  const { editionId = '', eventId = '' } = useParams(); const [event, setEvent] = useState<FestivalEvent | null>(null); const [state, setState] = useState<'LOADING' | 'READY' | 'ERROR' | 'NOT_FOUND'>('LOADING'); const [isSaving, setIsSaving] = useState(false); const [isConfirmingPublish, setIsConfirmingPublish] = useState(false); const [errors, setErrors] = useState<EventValidationErrors>({}); const [submitError, setSubmitError] = useState('')
  async function reload() { const item = await eventService.getForAdmin(editionId, eventId); setEvent(item); setState(item ? 'READY' : 'NOT_FOUND') }
  useEffect(() => { let active = true; void eventService.getForAdmin(editionId, eventId).then((item) => { if (active) { setEvent(item); setState(item ? 'READY' : 'NOT_FOUND') } }).catch(() => active && setState('ERROR')); return () => { active = false } }, [editionId, eventId])
  async function save(input: FestivalEventInput) { setIsSaving(true); setErrors({}); setSubmitError(''); try { await eventService.update(editionId, eventId, input); notify('success', 'Event details saved.'); await reload() } catch (error) { if (error instanceof EventValidationError) setErrors(error.fields); else setSubmitError(error instanceof Error ? error.message : 'Unable to save event.') } finally { setIsSaving(false) } }
  async function publish() { setIsSaving(true); setSubmitError(''); try { await eventService.publish(editionId, eventId); notify('success', 'Event published.'); setIsConfirmingPublish(false); await reload() } catch (error) { setSubmitError(error instanceof Error ? error.message : 'Unable to publish event.') } finally { setIsSaving(false) } }
  if (state === 'LOADING') return <Panel className="p-8"><LoadingIndicator label="Loading event" /></Panel>
  if (state === 'NOT_FOUND') return <Alert tone="info">Event not found.</Alert>
  if (state === 'ERROR' || !event) return <Alert tone="error">Unable to load this event.</Alert>
  return <div className="space-y-6"><header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><Link to={`/admin/editions/${editionId}/events`} className="text-sm font-semibold text-primary">← Events</Link><h1 className="mt-3 text-3xl font-bold text-text-primary">{event.name}</h1><p className="mt-2 font-mono text-xs text-text-secondary">{event.code}</p></div><div className="flex flex-wrap items-center gap-3"><Link className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 text-sm font-semibold text-primary" to={'/admin/registrations?edition='+encodeURIComponent(editionId)+'&event='+encodeURIComponent(eventId)}>View registrations</Link><EventStatusBadge status={event.status} />{event.status === 'DRAFT' && <Button type="button" variant="secondary" isLoading={isSaving} onClick={() => setIsConfirmingPublish(true)}>Publish event</Button>}</div></header>{isConfirmingPublish && <Panel className="border-warning/35 bg-warning/10 p-5" aria-live="polite"><h2 className="text-lg font-bold text-text-primary">Publish this event?</h2><p className="mt-2 text-sm text-text-secondary">Confirm registration rules, eligibility, fees and limits. Schedule, venue and judging details may be finalized later. Registration settings become locked on publication.</p><div className="mt-4 flex flex-wrap gap-3"><Button type="button" isLoading={isSaving} loadingLabel="Publishing event" onClick={() => void publish()}>Confirm publication</Button><Button type="button" variant="secondary" disabled={isSaving} onClick={() => setIsConfirmingPublish(false)}>Cancel</Button></div></Panel>}<EventForm key={event.updatedAt.toISOString()} event={event} isSaving={isSaving} errors={errors} submitError={submitError} onSubmit={save} /></div>
}
