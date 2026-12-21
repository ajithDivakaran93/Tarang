import { ParticipantHero } from '@/features/participant/components/ParticipantHero'
import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { publicEditionService } from '@/features/editions/services/publicEditionServiceInstance'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { membershipService } from '@/features/membership/services/membershipServiceInstance'
import { isBrowsableProgramme } from '@/features/editions/services/PublicEditionService'
import type { Edition } from '@/features/editions/types/edition'
import { Alert } from '@/shared/ui/Alert'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'
import { Panel } from '@/shared/ui/Panel'
import { getExplorerMembership } from '../services/explorerMembership'
import { eventService } from '../services/eventServiceInstance'
import { canEnterEventRegistration, eventRegistrationMessage, formatEventDateRange } from '../services/eventPresentation'
import type { FestivalEvent } from '../types/event'

interface PublicEventDetailPageProps {
  sharedExplorer?: boolean
  membershipReader?: Pick<typeof membershipService, 'getOwnMembership'>
  editionReader?: { getById(id: string): Promise<Edition | null> }
  eventReader?: { getPublished(editionId: string, eventId: string): Promise<FestivalEvent | null> }
}

export function PublicEventDetailPage({ editionReader = publicEditionService, eventReader = eventService, sharedExplorer = false, membershipReader = membershipService }: PublicEventDetailPageProps = {}) {
  const { editionId = '', eventId = '' } = useParams(); const [data, setData] = useState<{ edition: Edition; event: FestivalEvent } | null>(null); const [state, setState] = useState<'LOADING' | 'READY' | 'NOT_FOUND' | 'ERROR'>('LOADING')
  const { session } = useAuth()
  const uid = session.status === 'AUTHENTICATED' ? session.firebaseUser.uid : null
  const scope = uid ? editionId + ':' + uid : null
  const [access, setAccess] = useState<{ scope: string; allowed: boolean; joined: boolean } | null>(null)
  const [accessErrorScope, setAccessErrorScope] = useState<string | null>(null)
  const { state: returnState } = useLocation()
  useEffect(() => {
    setAccess(null)
    setAccessErrorScope(null)
    if (!uid || !scope || state !== 'READY' || !data || data.edition.id !== editionId || data.event.id !== eventId) return
    let active = true
    void getExplorerMembership(data.edition, uid, membershipReader).then(result => { if (active) setAccess({ scope, ...result }) }).catch(() => { if (active) { setAccess(null); setAccessErrorScope(scope) } })
    return () => { active = false }
  }, [editionId, eventId, uid, scope, state, data, membershipReader])
  useEffect(() => { let active = true; setState('LOADING'); void Promise.all([editionReader.getById(editionId), eventReader.getPublished(editionId, eventId)]).then(([edition, event]) => { if (!active) return; if (!edition || !event || event.editionId !== edition.id || event.status !== 'PUBLISHED' || (sharedExplorer && !isBrowsableProgramme(edition))) setState('NOT_FOUND'); else { setData({ edition, event }); setState('READY') } }).catch(() => active && setState('ERROR')); return () => { active = false } }, [editionId, eventId, editionReader, eventReader, sharedExplorer, uid])
  if (state === 'LOADING') return <Panel className="p-10"><LoadingIndicator label="Loading event" /></Panel>
  if (state === 'NOT_FOUND') return <Alert tone="info">This published event is unavailable or does not exist.</Alert>
  if (state === 'ERROR' || !data) return <Alert tone="error">This event could not be loaded.</Alert>
  const { edition, event } = data
  const joined = Boolean(scope && access?.scope === scope && access.joined)
  const canJoin = Boolean(scope && access?.scope === scope && access.allowed && !access.joined && edition.status === 'REGISTRATION_OPEN')
  const eligible = joined && canEnterEventRegistration(edition, event)
  const search = new URLSearchParams(typeof returnState?.explorerSearch === 'string' ? returnState.explorerSearch : '')
  if (sharedExplorer) search.set('edition', editionId); else search.delete('edition')
  const cataloguePath = (sharedExplorer ? '/events' : '/editions/' + encodeURIComponent(editionId) + '/events') + (search.size ? '?' + search.toString() : '')
  return <div className="space-y-4 sm:space-y-6"><ParticipantHero title={event.name} eyebrow={event.category + ' · ' + (event.type === 'GROUP' ? 'Group' : 'Solo')} description={formatEventDateRange(event.startsAt, event.endsAt)} image="/media/tarang-ensemble.webp"/><Link to={cataloguePath} className="inline-flex min-h-11 items-center rounded-lg border border-border bg-surface px-3 text-sm font-bold text-primary">Explore events</Link>
    {edition.isTest && <Alert tone="info">Test edition only. {access?.scope === scope && access?.allowed ? 'Your tester access is approved.' : 'Event browsing is open; registration requires organizer-approved access.'}</Alert>}
    {uid && accessErrorScope === scope && <Alert tone="error">Registration access could not be checked. Refresh to try again. You can still browse this event.</Alert>}
    {event.description && <Panel className="p-4 sm:p-6"><h2 className="text-lg font-bold text-primary">About the event</h2><p className="mt-2 whitespace-pre-line break-words text-sm leading-6 text-text-secondary">{event.description}</p></Panel>}
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]"><Panel className="participant-accent-line h-fit p-4 sm:p-6 lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1"><p className="text-xs font-bold uppercase tracking-wide text-action">Event information</p>{joined && <h2 className="mt-3 text-xl font-bold">{eventRegistrationMessage(edition, event)}</h2>}<dl className="mt-5 space-y-3 text-sm"><div><dt className="text-text-secondary">Entry</dt><dd className="font-semibold">{event.maxParticipants === null ? `${event.minParticipants}+` : event.minParticipants === event.maxParticipants ? event.minParticipants : `${event.minParticipants}–${event.maxParticipants}`} participant{event.maxParticipants === 1 ? '' : 's'}</dd></div><div><dt className="text-text-secondary">Fee</dt><dd className="font-semibold">{event.feeAmountPaise === 0 ? 'Free' : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(event.feeAmountPaise / 100)}</dd></div><div><dt className="text-text-secondary">Venue</dt><dd className="font-semibold">{event.venue || 'Not applicable / to be announced'}</dd></div></dl>{eligible ? <Link to={`/editions/${encodeURIComponent(edition.id)}/events/${encodeURIComponent(event.id)}/register`} state={{ explorerSearch: search.toString(), explorerOrigin: sharedExplorer ? 'shared' : 'edition' }} className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-action px-5 text-sm font-bold text-white transition-colors hover:bg-action-hover">Register for this event</Link> : canJoin ? <Link to={`/editions/${encodeURIComponent(edition.id)}/register`} className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-action px-5 text-sm font-bold text-white">Join edition</Link> : null}</Panel><div className="space-y-4 lg:col-start-1 lg:row-start-1"><Panel className="p-4 sm:p-8"><h2 className="text-2xl font-bold">Rules and eligibility</h2><h3 className="mt-6 font-bold">Eligibility</h3><p className="mt-2 whitespace-pre-line text-sm leading-6 text-text-secondary">{event.eligibility}</p><h3 className="mt-6 font-bold">Rules</h3><p className="mt-2 whitespace-pre-line text-sm leading-6 text-text-secondary">{event.rules}</p></Panel><Panel className="p-4 sm:p-8"><h2 className="text-2xl font-bold">Judging and prizes</h2><ul className="mt-5 list-disc space-y-2 pl-5 text-sm text-text-secondary">{event.judgingCriteria.map((criterion) => <li key={criterion}>{criterion}</li>)}</ul><div className="mt-6 grid gap-3 sm:grid-cols-2">{event.prizes.map((prize) => <div key={prize.position} className="rounded-xl border border-border bg-background p-4"><p className="font-bold">{prize.label}</p><p className="mt-1 text-sm text-text-secondary">{prize.points} points</p></div>)}</div></Panel></div>
      
    </div></div>
}
