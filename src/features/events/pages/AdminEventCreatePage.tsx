import { useToast } from '@/shared/ui/toastContext'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { EventForm } from '../components/EventForm'
import { EventValidationError } from '../services/EventService'
import { eventService } from '../services/eventServiceInstance'
import type { EventValidationErrors } from '../services/eventValidation'
import type { FestivalEventInput } from '../types/event'

export function AdminEventCreatePage() {
  const notify = useToast()
  const { editionId = '' } = useParams(); const navigate = useNavigate(); const [isSaving, setIsSaving] = useState(false); const [errors, setErrors] = useState<EventValidationErrors>({}); const [submitError, setSubmitError] = useState('')
  async function create(input: FestivalEventInput) { setIsSaving(true); setErrors({}); setSubmitError(''); try { const result = await eventService.create(editionId, input); notify('success', 'Event draft created.'); navigate(`/admin/editions/${editionId}/events/${result.eventId}`, { replace: true }) } catch (error) { if (error instanceof EventValidationError) setErrors(error.fields); else setSubmitError(error instanceof Error ? error.message : 'Unable to create event.') } finally { setIsSaving(false) } }
  return <div className="space-y-6"><header><Link to={`/admin/editions/${editionId}/events`} className="text-sm font-semibold text-primary">← Events</Link><h1 className="mt-3 text-3xl font-bold text-text-primary">Create event draft</h1><p className="mt-2 text-sm text-text-secondary">Drafts remain private. Publication requires complete operational configuration.</p></header><EventForm isSaving={isSaving} errors={errors} submitError={submitError} onSubmit={create} /></div>
}
