import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { publicEditionService } from '@/features/editions/services/publicEditionServiceInstance'
import type { Edition } from '@/features/editions/types/edition'
import { membershipService } from '@/features/membership/services/membershipServiceInstance'
import { eventRegistrationService } from '@/features/registrations/services/eventRegistrationServiceInstance'
import type { EventRegistration } from '@/features/registrations/types/eventRegistration'
import { buildRegistrationCart } from '@/features/registrations/services/registrationCart'
import { eventRegistrationErrorMessage } from '@/features/registrations/services/EventRegistrationService'
import { Alert } from '@/shared/ui/Alert'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'
import { Panel } from '@/shared/ui/Panel'
import { eventService } from '../services/eventServiceInstance'
import { canEnterEventRegistration, eventRegistrationMessage, formatEventDateRange } from '../services/eventPresentation'
import { filterExplorerEvents, isActiveExplorerEntry, explorerSoloCount, eventFeeLabel } from '../services/eventExplorer'
import type { FestivalEvent } from '../types/event'

interface PublicEventListPageProps {
  editionReader?: { getById(id: string): Promise<Edition | null> }
  eventReader?: { listPublished(editionId: string): Promise<FestivalEvent[]> }
}

export function PublicEventListPage({ editionReader = publicEditionService, eventReader = eventService }: PublicEventListPageProps = {}) {
  const { editionId = '' } = useParams()
  const { session } = useAuth()
  const uid = session.status === 'AUTHENTICATED' ? session.firebaseUser.uid : null
  const [edition, setEdition] = useState<Edition | null>(null)
  const [events, setEvents] = useState<FestivalEvent[]>([])
  const [params, setParams] = useSearchParams()
  const search = params.get('q') ?? ''
  const category = params.get('category') ?? 'ALL'
  const type = params.get('type') ?? 'ALL'
  const [state, setState] = useState<'LOADING' | 'READY' | 'NOT_FOUND' | 'ERROR'>('LOADING')
  const [summary, setSummary] = useState<{ scope: string; joined: boolean; entries: EventRegistration[] } | null>(null)
  const [pendingEvent, setPendingEvent] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ scope: string; error: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const inFlight = useRef(false)
  const requestKeys = useRef(new Map<string, string>())
  const [now, setNow] = useState(() => new Date())
  const scope = editionId + ':' + uid
  const own = summary?.scope === scope ? summary : null
  const base = '/editions/' + encodeURIComponent(editionId)
  const participant = '/participant/editions/' + encodeURIComponent(editionId)
  function filter(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (!value || value === 'ALL') next.delete(key); else next.set(key, value)
    setParams(next, { replace: true })
  }
  useEffect(() => {
    let active = true
    setState('LOADING')
    void editionReader.getById(editionId).then(async (item) => {
      if (!active) return
      if (!item) { setState('NOT_FOUND'); return }
      const list = await eventReader.listPublished(editionId)
      if (active) { setEdition(item); setEvents([...list].sort((a,b) => a.name.localeCompare(b.name))); setState('READY') }
    }).catch(() => { if (active) setState('ERROR') })
    return () => { active = false }
  }, [editionId, editionReader, eventReader, uid])
  useEffect(() => {
    if (!uid || state !== 'READY') return
    let active = true
    void membershipService.getOwnMembership(editionId, uid).then(async (member) => {
      const entries = member ? await eventRegistrationService.listMine(editionId) : []
      if (active) setSummary({ scope, joined: Boolean(member), entries })
    }).catch(() => { if (active) setSummary(null) })
    return () => { active = false }
  }, [editionId, uid, scope, state])
  useEffect(() => { const timer = window.setInterval(() => setNow(new Date()), 15000); return () => window.clearInterval(timer) }, [])
  const categories = useMemo(() => [...new Set(events.map((item) => item.category))].sort(), [events])
  const visible = filterExplorerEvents(events, search, category, type)
  const cart = buildRegistrationCart(own?.entries ?? [], editionId, uid ?? '', now)
  if (state === 'LOADING') return <Panel className="p-10"><LoadingIndicator label="Loading events" /></Panel>
  if (state === 'NOT_FOUND') return <Alert tone="info">This edition is unavailable. <Link to="/auth" className="font-bold underline">Sign in</Link> if you have been invited.</Alert>
  if (state === 'ERROR' || !edition) return <Alert tone="error">Events could not be loaded. Refresh to try again.</Alert>
  async function quickRegister(item: FestivalEvent) {
    if (!own?.joined || !uid || !edition || item.type !== 'INDIVIDUAL' || item.modelRequired || inFlight.current || !canEnterEventRegistration(edition, item, new Date())) return
    const key = scope + ':' + item.id
    const requestKey = requestKeys.current.get(key) ?? globalThis.crypto?.randomUUID?.() ?? ('request-' + Date.now() + '-' + Math.random().toString(36).slice(2))
    requestKeys.current.set(key, requestKey)
    inFlight.current = true; setBusy(true); setNotice(null)
    try {
      const result = await eventRegistrationService.createIndividual(editionId, item.id, requestKey)
      setSummary((previous) => previous?.scope === scope ? { ...previous, entries: [...previous.entries.filter((entry) => entry.id !== result.id), result] } : previous)
      setNotice({ scope, error: false, text: item.name + (result.status === 'CONFIRMED' ? ' — registered successfully.' : ' — registration submitted. Payment is pending.') })
      requestKeys.current.delete(key); setPendingEvent(null); setNow(new Date())
    } catch (error) { setNotice({ scope, error: true, text: eventRegistrationErrorMessage(error) }) }
    finally { inFlight.current = false; setBusy(false) }
  }
  const returnState = { explorerSearch: params.toString() }
  const activeEntries = own?.entries.filter(isActiveExplorerEntry) ?? []
  return <div className="space-y-6">
    <header className="rounded-panel bg-public-purple p-5 text-white sm:p-8">
      <Link to={base} className="text-sm font-semibold text-white/80">← {edition.name}</Link>
      <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Explore events</h1>
      <p className="mt-2 text-sm text-white/80">Discover your interests, choose your events and be part of the festival.</p>
      {own?.joined && <p className="mt-3 text-sm font-semibold">{explorerSoloCount(own.entries)} of 5 solo registrations · Group events have separate limits</p>}
    </header>
    <nav aria-label="Edition registration navigation" className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-border bg-background py-3">
      <span className="rounded-xl bg-primary px-3 py-3 text-sm font-bold text-white">Explore Events</span>
      <Link className="inline-flex min-h-11 items-center rounded-xl border border-border px-3 text-sm font-bold text-primary" to={participant + '/events'}>My Registrations{own ? ' (' + activeEntries.length + ')' : ''}</Link>
      <Link className="inline-flex min-h-11 items-center rounded-xl bg-action px-3 text-sm font-bold text-white" to={participant + '/cart'}>Registration Summary{own ? ' (' + cart.entries.length + ')' : ''}</Link>
      {own && !own.joined && <Link className="inline-flex min-h-11 items-center text-sm font-bold text-primary" to={base + '/register'}>Join edition</Link>}
    </nav>
    {notice?.scope === scope && <div role="status"><Alert tone={notice.error ? 'error' : 'info'}>{notice.text}</Alert></div>}
    <section aria-label="Event filters" className="space-y-3">
      <label htmlFor="event-search" className="text-sm font-bold">Search events</label>
      <input id="event-search" type="search" value={search} onChange={(e) => filter('q', e.target.value)} placeholder="Search by name or category" className="min-h-12 w-full rounded-xl border border-border bg-surface px-4 text-text-primary" />
      <div className="flex flex-wrap gap-2" aria-label="Entry type">{[['ALL','All events'],['INDIVIDUAL','Solo'],['GROUP','Group']].map(([key,label]) => <button key={key} type="button" aria-pressed={type === key} onClick={() => filter('type', key)} className={`min-h-11 rounded-xl border px-4 text-sm font-bold ${type === key ? 'bg-primary text-white border-primary' : 'bg-surface border-border text-text-primary'}`}>{label}</button>)}</div>
      <div className="flex flex-wrap items-center gap-3"><label htmlFor="event-category" className="text-sm font-bold">Category</label><select id="event-category" value={category} onChange={(e) => filter('category', e.target.value)} className="min-h-11 max-w-full rounded-xl border border-border bg-surface px-3"><option value="ALL">All categories</option>{categories.map((item) => <option key={item}>{item}</option>)}</select><button type="button" onClick={() => setParams({}, { replace: true })} className="min-h-11 text-sm font-bold text-primary">Clear filters</button></div>
      <p aria-live="polite" className="text-sm text-text-secondary">{visible.length} of {events.length} events</p>
    </section>
    {visible.length === 0 ? <Panel className="p-8 text-center">{events.length ? 'No matching events. Try another search or clear filters.' : 'Events will be announced soon.'}</Panel> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {visible.map((item) => {
        const entry = activeEntries.find((registration) => registration.eventId === item.id)
        const available = canEnterEventRegistration(edition, item, now)
        const path = base + '/events/' + encodeURIComponent(item.id)
        const full = own && item.type === 'INDIVIDUAL' && explorerSoloCount(own.entries) >= 5
        return <article key={item.id}><Panel className="relative flex h-full flex-col overflow-hidden border border-border bg-surface p-0 transition-colors hover:border-primary/40"><div aria-hidden="true" className="h-1 bg-primary/70" /><div className="flex flex-1 flex-col gap-4 p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-2"><span className="text-xs font-bold uppercase tracking-widest text-action">{item.category}</span><span className="rounded-full border border-border px-2.5 py-1 text-xs font-semibold text-text-secondary">{item.type === 'GROUP' ? 'Group Event' : 'Solo Event'}</span></div>
          <h2 className="text-xl font-bold leading-tight tracking-tight text-text-primary sm:text-2xl">{item.name}</h2><div className="flex flex-wrap items-baseline justify-between gap-2 border-y border-border py-3"><span className="text-xs font-semibold text-text-secondary">Registration fee {item.type === 'GROUP' ? '(per group)' : '(per participant)'}</span><span className="text-base font-semibold text-text-primary">{eventFeeLabel(item.feeAmountPaise)}</span></div>
          <p className="text-sm text-text-secondary">{item.type === 'GROUP' ? `${item.minParticipants}${item.maxParticipants === null ? '+' : '–' + item.maxParticipants} participants` : 'Individual entry'}{item.genderEligibility === 'MEN' ? ' · Men only' : item.genderEligibility === 'WOMEN' ? ' · Women only' : ''}{item.modelRequired ? ' · Supporting model required' : ''}</p>
          <p className="text-sm text-text-secondary">{formatEventDateRange(item.startsAt, item.endsAt)}</p>
          <details className="text-sm"><summary className="min-h-11 cursor-pointer py-2 font-semibold text-primary">Event Guidelines & Details</summary><div className="space-y-2 whitespace-pre-line break-words text-text-secondary"><p>{item.description || 'Description to be announced.'}</p><p>{item.rules || 'Rules to be announced.'}</p>{item.eligibility && <p>{item.eligibility}</p>}<p>Venue: {item.venue || 'To be announced'}</p><Link to={path} state={returnState} className="inline-flex min-h-11 items-center font-bold text-primary">Full event details →</Link></div></details>
          <div className="mt-auto space-y-2">
            {entry && item.maxEntriesPerParticipant === 1 ? <Link to={participant + '/registrations/' + entry.id} className="flex min-h-12 items-center justify-center rounded-xl border border-border px-3 text-sm font-bold text-primary">{entry.status === 'CONFIRMED' ? 'Registered' : entry.status === 'PENDING_PAYMENT' ? 'Awaiting Payment · View Registration' : 'Awaiting Member Consent'}</Link> : available && !full && own?.joined && item.type === 'INDIVIDUAL' && !item.modelRequired && item.maxEntriesPerParticipant === 1 ? (pendingEvent === scope + ':' + item.id ? <div className="space-y-2"><p className="text-sm">Confirm your registration for {item.name}?</p>{item.rules && <p className="text-xs text-text-secondary">Review the rules above before confirming.</p>}<button type="button" disabled={busy} onClick={() => void quickRegister(item)} className="min-h-12 w-full rounded-xl bg-action px-3 font-bold text-white disabled:opacity-50">{busy ? 'Submitting…' : item.feeAmountPaise === 0 ? 'Confirm Registration' : 'Confirm Registration'}</button><button type="button" disabled={busy} onClick={() => setPendingEvent(null)} className="min-h-11 w-full text-sm font-bold text-primary">Cancel</button></div> : <button type="button" disabled={busy} onClick={() => { setPendingEvent(scope + ':' + item.id); setNotice(null) }} className="min-h-12 w-full rounded-xl bg-action px-3 text-sm font-bold text-white disabled:opacity-50">Register</button>) : available && !full ? <Link to={path + '/register'} state={returnState} className="flex min-h-12 items-center justify-center rounded-xl bg-action px-3 text-sm font-bold text-white">{item.type === 'GROUP' ? 'Register Group' : 'Register'}</Link> : <p className="text-sm font-semibold text-text-secondary">{full ? 'Solo registration limit reached' : eventRegistrationMessage(edition, item, now)}</p>}
          </div>
        </div></Panel></article>
      })}
    </div>}
  </div>
}
