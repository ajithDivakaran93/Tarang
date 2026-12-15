import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { publicEditionService } from '@/features/editions/services/publicEditionServiceInstance'
import type { Edition } from '@/features/editions/types/edition'
import { Alert } from '@/shared/ui/Alert'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'
import { Panel } from '@/shared/ui/Panel'
import { eventService } from '../services/eventServiceInstance'
import { canEnterEventRegistration, eventRegistrationMessage, formatEventDateRange } from '../services/eventPresentation'
import type { FestivalEvent } from '../types/event'

interface PublicEventDetailPageProps {
  editionReader?: { getById(id: string): Promise<Edition | null> }
  eventReader?: { getPublished(editionId: string, eventId: string): Promise<FestivalEvent | null> }
}

export function PublicEventDetailPage({ editionReader = publicEditionService, eventReader = eventService }: PublicEventDetailPageProps = {}) {
  const { editionId = '', eventId = '' } = useParams(); const [data, setData] = useState<{ edition: Edition; event: FestivalEvent } | null>(null); const [state, setState] = useState<'LOADING' | 'READY' | 'NOT_FOUND' | 'ERROR'>('LOADING')
  useEffect(() => { let active = true; void Promise.all([editionReader.getById(editionId), eventReader.getPublished(editionId, eventId)]).then(([edition, event]) => { if (!active) return; if (!edition || !event || event.editionId !== edition.id) setState('NOT_FOUND'); else { setData({ edition, event }); setState('READY') } }).catch(() => active && setState('ERROR')); return () => { active = false } }, [editionId, eventId, editionReader, eventReader])
  if (state === 'LOADING') return <Panel className="p-10"><LoadingIndicator label="Loading event" /></Panel>
  if (state === 'NOT_FOUND') return <Alert tone="info">This published event is unavailable or does not exist.</Alert>
  if (state === 'ERROR' || !data) return <Alert tone="error">This event could not be loaded.</Alert>
  const { edition, event } = data; const eligible = canEnterEventRegistration(edition, event)
  return <div className="space-y-7"><Link to={`/editions/${editionId}/events`} className="inline-flex min-h-11 items-center text-sm font-bold text-primary">← Event catalog</Link><section className="relative overflow-hidden rounded-[2rem] bg-public-purple p-7 text-white sm:p-10 lg:p-14"><div aria-hidden="true" className="festival-noise absolute inset-0" /><div className="relative"><p className="text-xs font-bold uppercase tracking-[0.22em] text-festival-cyan">{event.category} · {event.type} · {event.mode}</p><h1 className="mt-4 max-w-4xl text-4xl font-bold tracking-tight sm:text-5xl">{event.name}</h1><p className="mt-5 max-w-3xl text-base leading-7 text-white/75">{event.description}</p><p className="mt-6 font-semibold">{formatEventDateRange(event.startsAt, event.endsAt)}</p></div></section>
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]"><div className="space-y-6"><Panel className="p-6 sm:p-8"><h2 className="text-2xl font-bold">Rules and eligibility</h2><h3 className="mt-6 font-bold">Eligibility</h3><p className="mt-2 whitespace-pre-line text-sm leading-6 text-text-secondary">{event.eligibility}</p><h3 className="mt-6 font-bold">Rules</h3><p className="mt-2 whitespace-pre-line text-sm leading-6 text-text-secondary">{event.rules}</p></Panel><Panel className="p-6 sm:p-8"><h2 className="text-2xl font-bold">Judging and prizes</h2><ul className="mt-5 list-disc space-y-2 pl-5 text-sm text-text-secondary">{event.judgingCriteria.map((criterion) => <li key={criterion}>{criterion}</li>)}</ul><div className="mt-6 grid gap-3 sm:grid-cols-2">{event.prizes.map((prize) => <div key={prize.position} className="rounded-xl border border-border bg-background p-4"><p className="font-bold">{prize.label}</p><p className="mt-1 text-sm text-text-secondary">{prize.points} points</p></div>)}</div></Panel></div>
      <Panel className="h-fit p-6 lg:sticky lg:top-24"><p className="text-xs font-bold uppercase tracking-wide text-action">Registration</p><h2 className="mt-3 text-xl font-bold">{eventRegistrationMessage(edition, event)}</h2><dl className="mt-5 space-y-3 text-sm"><div><dt className="text-text-secondary">Entry</dt><dd className="font-semibold">{event.maxParticipants === null ? `${event.minParticipants}+` : event.minParticipants === event.maxParticipants ? event.minParticipants : `${event.minParticipants}–${event.maxParticipants}`} participant{event.maxParticipants === 1 ? '' : 's'}</dd></div><div><dt className="text-text-secondary">Fee</dt><dd className="font-semibold">{event.feeAmountPaise === 0 ? 'Free' : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(event.feeAmountPaise / 100)}</dd></div><div><dt className="text-text-secondary">Venue</dt><dd className="font-semibold">{event.venue || 'Not applicable / to be announced'}</dd></div></dl>{eligible ? <Link to={`/editions/${edition.id}/events/${event.id}/register`} className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-action px-5 text-sm font-bold text-white transition-colors hover:bg-action-hover">Register for this event</Link> : <div className="mt-6 rounded-xl border border-border bg-background p-4 text-sm text-text-secondary">No registration action is available in the current lifecycle/window.</div>}</Panel>
    </div></div>
}
