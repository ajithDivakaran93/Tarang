import { ParticipantHero } from '@/features/participant/components/ParticipantHero'
import { useToast } from '@/shared/ui/toastContext'
import { ToastFeedback } from '@/shared/ui/ToastFeedback'
import { isVisibleRegistration } from '../services/registrationVisibility'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useLocation } from 'react-router-dom'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { publicEditionService } from '@/features/editions/services/publicEditionServiceInstance'
import type { Edition } from '@/features/editions/types/edition'
import { eventService } from '@/features/events/services/eventServiceInstance'
import { canEnterEventRegistration } from '@/features/events/services/eventPresentation'
import type { FestivalEvent } from '@/features/events/types/event'
import { membershipService } from '@/features/membership/services/membershipServiceInstance'
import type { EditionMembership } from '@/features/membership/types/membership'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'
import { Panel } from '@/shared/ui/Panel'
import { eventRegistrationErrorMessage } from '../services/EventRegistrationService'
import type { EventRegistrationService } from '../services/EventRegistrationService'
import { eventRegistrationService } from '../services/eventRegistrationServiceInstance'
import type { EventRegistration } from '../types/eventRegistration'
import { GroupRosterEditor } from '../components/GroupRosterEditor'
import type { GroupRosterMember } from '../types/groupRoster'
import { ModelConsentPanel } from '../components/ModelConsentPanel'
import { RegistrationStatusBadge } from '../components/RegistrationStatusBadge'

type State = { status: 'LOADING' } | { status: 'ERROR' } | { status: 'NOT_FOUND' } | { status: 'READY'; edition: Edition; event: FestivalEvent; membership: EditionMembership | null }

function requestKey() { return globalThis.crypto?.randomUUID?.() ?? `request-${Date.now()}-${Math.random().toString(36).slice(2)}` }

interface EventRegistrationPageProps {
  editionReader?: { getById(id: string): Promise<Edition | null> }
  eventReader?: { getPublished(editionId: string, eventId: string): Promise<FestivalEvent | null> }
  membershipReader?: { getOwnMembership(editionId: string, userId: string): Promise<EditionMembership | null> }
  registrationGateway?: Pick<EventRegistrationService, 'createIndividual' | 'createGroup'> & Partial<Pick<EventRegistrationService, 'createCoordinatorGroup'>>
}

export function EventRegistrationPage({
  editionReader = publicEditionService,
  eventReader = eventService,
  membershipReader = membershipService,
  registrationGateway = eventRegistrationService,
}: EventRegistrationPageProps = {}) {
  const notify = useToast()
  const { editionId = '', eventId = '' } = useParams(); const { session } = useAuth(); const location = useLocation()
  const explorerSearch = new URLSearchParams(typeof location.state?.explorerSearch === 'string' ? location.state.explorerSearch : '')
  const sharedExplorer = location.state?.explorerOrigin === 'shared'
  if (sharedExplorer) explorerSearch.set('edition', editionId)
  else explorerSearch.delete('edition')
  const explorerPath = (sharedExplorer ? '/events' : `/editions/${encodeURIComponent(editionId)}/events`) + (explorerSearch.size ? '?' + explorerSearch.toString() : '')
  const [state, setState] = useState<State>({ status: 'LOADING' }); const [members, setMembers] = useState<GroupRosterMember[]>([]); const [confirmed, setConfirmed] = useState(false)
  const [saving, setSaving] = useState(false); const [error, setError] = useState(''); const [result, setResult] = useState<EventRegistration | null>(null)
  const keyRef = useRef(requestKey()); const authenticatedUid = session.status === 'AUTHENTICATED' ? session.firebaseUser.uid : null
  const requestScope = `${authenticatedUid ?? 'anonymous'}:${editionId}:${eventId}`; const requestScopeRef = useRef(requestScope)
  useEffect(() => {
    if (!authenticatedUid) return
    let active = true; requestScopeRef.current = requestScope; keyRef.current = requestKey(); setState({ status: 'LOADING' }); setResult(null); setError(''); setSaving(false); setMembers([]); setConfirmed(false)
    void Promise.all([editionReader.getById(editionId), eventReader.getPublished(editionId, eventId), membershipReader.getOwnMembership(editionId, authenticatedUid)])
      .then(([edition, event, membership]) => { if (!active) return; setState(edition && event ? { status: 'READY', edition, event, membership } : { status: 'NOT_FOUND' }) })
      .catch(() => active && setState({ status: 'ERROR' }))
    return () => { active = false }
  }, [authenticatedUid, editionId, eventId, editionReader, eventReader, membershipReader, requestScope])
  if (session.status !== 'AUTHENTICATED') return null
  if (state.status === 'LOADING') return <Panel className="flex min-h-64 items-center justify-center"><LoadingIndicator label="Preparing event registration" /></Panel>
  if (state.status === 'NOT_FOUND') return <Alert tone="info">This event is unavailable or does not exist.</Alert>
  if (state.status === 'ERROR') return <Alert tone="error">Registration information could not be loaded.</Alert>
  const { edition, event, membership } = state; const available = canEnterEventRegistration(edition, event)
  async function createGroupEntry() {
    if (!registrationGateway.createCoordinatorGroup) throw new Error('Group registration unavailable.')
    return registrationGateway.createCoordinatorGroup(edition.id, event.id, members, keyRef.current)
  }
  async function submit() {
    if (saving) return
    if (!confirmed) { setError('Confirm that the registration details are correct.'); return }
    const submissionScope = requestScope; setSaving(true); setError('')
    try {
      const created = event.type === 'INDIVIDUAL'
        ? await registrationGateway.createIndividual(edition.id, event.id, keyRef.current)
        : await createGroupEntry()
      if (requestScopeRef.current === submissionScope) {
        if (isVisibleRegistration(created)) { setResult(created); notify('success', created.status === 'CONFIRMED' ? 'Event registration confirmed.' : 'Event registration submitted.') }
        else { keyRef.current = requestKey(); setError('This registration is no longer available. Please submit a new request if you still wish to register.') }
      }
    } catch (cause) { if (requestScopeRef.current === submissionScope) setError(eventRegistrationErrorMessage(cause)) }
    finally { if (requestScopeRef.current === submissionScope) setSaving(false) }
  }
  if (result) return <div className="space-y-4 sm:space-y-6"><ParticipantHero title={result.status === 'PENDING_PAYMENT' ? 'Registration Submitted' : result.status === 'CONFIRMED' ? 'You’re registered!' : 'Group invitation sent'} eyebrow={edition.name} /><Panel className="participant-accent-line p-5 sm:p-8"><RegistrationStatusBadge status={result.status} /><p className="mt-3 text-text-secondary">{result.status === 'CONFIRMED' ? 'Your free event entry is confirmed.' : result.status === 'PENDING_PAYMENT' ? 'Your registration is submitted and awaiting payment. New payment reservations are valid for 48 hours. Review payment options on Registration Fees.' : 'This legacy invitation-based entry is awaiting member responses.'}</p><dl className="mt-6 grid gap-4 border-y border-border py-5 sm:grid-cols-2"><div><dt className="text-xs font-bold uppercase text-text-secondary">Event</dt><dd className="mt-1 font-semibold">{result.eventNameSnapshot}</dd></div><div><dt className="text-xs font-bold uppercase text-text-secondary">Amount</dt><dd className="mt-1 font-semibold">{result.amountPaise === 0 ? 'Free' : new Intl.NumberFormat('en-IN', { style: 'currency', currency: result.currency }).format(result.amountPaise / 100)}</dd></div></dl><div className="mt-6 flex flex-wrap gap-3"><Link className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-action px-5 font-bold text-white sm:w-auto" to={explorerPath}>Explore More Events</Link><Link className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-border px-5 font-bold text-primary sm:w-auto" to={`/participant/editions/${edition.id}/cart`}>Registration Fees</Link><Link className="inline-flex min-h-12 items-center px-3 font-bold text-primary" to={`/participant/editions/${edition.id}/registrations/${result.id}`}>{event.type === 'GROUP' ? 'Manage Members' : 'View registration'}</Link></div></Panel></div>
  return <div className="space-y-4 sm:space-y-6"><ParticipantHero title={event.name} eyebrow={edition.name} description="Review the event requirements and confirm your participation." image="/media/tarang-ensemble.webp"/><Link className="inline-flex min-h-11 items-center rounded-lg border border-border bg-surface px-3 text-sm font-bold text-primary" to={explorerPath}>Explore events</Link>
    {!membership && <Alert tone="info">Join this edition before registering for an event. <Link className="font-bold underline" to={`/editions/${edition.id}/register`}>Complete edition registration</Link>.</Alert>}
    {!available && <Alert tone="info">Registration is unavailable for the current edition lifecycle or event window.</Alert>}
    {membership && event.modelRequired && <><Alert tone="info">This event requires one supporting model. The model must consent from their own account before the competing artist registers.</Alert><ModelConsentPanel key={requestScope} editionId={edition.id} eventId={event.id} /></>}
    {membership && available && <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,24rem)] xl:items-start"><Panel className="participant-accent-line h-fit p-4 sm:p-6 lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1"><p className="text-sm font-bold text-primary">Entry fee</p><p className="mt-3 text-3xl font-bold text-primary">{event.feeAmountPaise === 0 ? 'Free' : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(event.feeAmountPaise / 100)}</p><p className="mt-3 text-sm leading-6 text-text-secondary">{event.type === 'GROUP' ? 'Fee per group entry. ' : ''}{event.feeAmountPaise > 0 ? 'New paid entries are held for 48 hours. Registration is confirmed only after payment.' : 'No registration fee is required for this event.'}</p></Panel><Panel className="p-4 sm:p-8 lg:col-start-1 lg:row-start-1"><h2 className="text-2xl font-bold">{event.type === 'GROUP' ? 'Build your group' : 'Individual entry'}</h2><dl className="mt-5 grid gap-4 sm:grid-cols-2"><div><dt className="text-xs font-bold uppercase text-text-secondary">Tarang ID</dt><dd className="mt-1 font-semibold">{membership.tarangId}</dd></div><div><dt className="text-xs font-bold uppercase text-text-secondary">Company</dt><dd className="mt-1 font-semibold">{membership.companyNameSnapshot}</dd></div></dl>{event.type === 'GROUP' && <div className="mt-6"><GroupRosterEditor key={requestScope} members={members} onChange={setMembers} minimum={event.minParticipants} maximum={Math.min(50,event.maxParticipants ?? 50)} disabled={saving} /><p className="mt-4 text-sm text-text-secondary">You can register without adding members. Member details can be added later; advance member verification is not required for registration or fees.</p></div>}<label className="mt-6 flex min-h-11 items-start gap-3 text-sm"><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-1 h-5 w-5 accent-primary" /><span>{event.type === 'GROUP' ? 'I confirm that the group represents my company and that any members listed have agreed to share their details.' : 'I confirm my entry details.'}</span></label>{error && <ToastFeedback tone="error" message={error} />}<Button className="mt-6 w-full sm:w-auto" disabled={!confirmed || saving} isLoading={saving} loadingLabel="Submitting registration" onClick={() => void submit()}>{event.type === 'GROUP' ? 'Confirm Group Registration' : event.feeAmountPaise === 0 ? 'Confirm Registration' : 'Confirm Registration'}</Button></Panel>
      </div>}
  </div>
}
