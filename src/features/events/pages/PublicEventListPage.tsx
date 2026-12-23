import { ParticipantHero } from '@/features/participant/components/ParticipantHero'
import { ParticipantEditionNav } from '@/features/participant/components/ParticipantEditionNav'
import { ToastFeedback } from '@/shared/ui/ToastFeedback'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { isBrowsableProgramme } from '@/features/editions/services/PublicEditionService'
import { publicEditionService } from '@/features/editions/services/publicEditionServiceInstance'
import type { Edition } from '@/features/editions/types/edition'
import { getExplorerMembership } from '../services/explorerMembership'
import { eventRegistrationService } from '@/features/registrations/services/eventRegistrationServiceInstance'
import type { EventRegistration } from '@/features/registrations/types/eventRegistration'
import { buildRegistrationCart } from '@/features/registrations/services/registrationCart'
import { eventRegistrationErrorMessage } from '@/features/registrations/services/EventRegistrationService'
import { Alert } from '@/shared/ui/Alert'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'
import { Panel } from '@/shared/ui/Panel'
import { eventService } from '../services/eventServiceInstance'
import { canEnterEventRegistration, eventRegistrationMessage, formatEventDateRange } from '../services/eventPresentation'
import { DisciplineMark } from '../components/DisciplineMark'
import { disciplineMotif, eventDiscipline, participationLabel, publicHighlightDiscipline, publicHighlightDisciplines } from '../services/eventCardPresentation'
import { filterExplorerEvents, isActiveExplorerEntry, explorerSoloCount, eventFeeLabel } from '../services/eventExplorer'
import type { FestivalEvent } from '../types/event'

interface PublicEventListPageProps {
  editionIdOverride?: string
  sharedExplorer?: boolean
  editionReader?: { getById(id: string): Promise<Edition | null> }
  eventReader?: { listPublished(editionId: string): Promise<FestivalEvent[]> }
}

export function PublicEventListPage({ editionReader = publicEditionService, eventReader = eventService, editionIdOverride, sharedExplorer = false }: PublicEventListPageProps = {}) {
  const route = useParams()
  const editionId = editionIdOverride ?? route.editionId ?? ''
  const { session } = useAuth()
  const uid = session.status === 'AUTHENTICATED' ? session.firebaseUser.uid : null
  const [edition, setEdition] = useState<Edition | null>(null)
  const [events, setEvents] = useState<FestivalEvent[]>([])
  const [params, setParams] = useSearchParams()
  const search = params.get('q') ?? ''
  const category = params.get('category') ?? 'ALL'
  const type = params.get('type') ?? 'ALL'
  const discipline = sharedExplorer ? publicHighlightDiscipline(params.get('discipline')) : null
  const hasFilters = Boolean(search || category !== 'ALL' || type !== 'ALL' || discipline)
  const [state, setState] = useState<'LOADING' | 'READY' | 'NOT_FOUND' | 'ERROR'>('LOADING')
  const [summary, setSummary] = useState<{ scope: string; allowed: boolean; joined: boolean; entries: EventRegistration[] } | null>(null)
  const [accessErrorScope, setAccessErrorScope] = useState<string | null>(null)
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
    next.delete('view')
    if (key === 'category') next.delete('discipline')
    if (!value || value === 'ALL') next.delete(key); else next.set(key, value)
    setParams(next, { replace: true })
  }
  useEffect(() => {
    let active = true
    setState('LOADING')
    void editionReader.getById(editionId).then(async (item) => {
      if (!active) return
      if (!item || (sharedExplorer && !isBrowsableProgramme(item))) { setState('NOT_FOUND'); return }
      const list = await eventReader.listPublished(editionId)
      if (active) { setEdition(item); setEvents(list.filter(event => event.editionId === editionId && event.status === 'PUBLISHED').sort((a,b) => a.name.localeCompare(b.name))); setState('READY') }
    }).catch(() => { if (active) setState('ERROR') })
    return () => { active = false }
  }, [editionId, editionReader, eventReader, uid, sharedExplorer])
  useEffect(() => {
    setSummary(null)
    setAccessErrorScope(null)
    if (!uid || state !== 'READY' || !edition || edition.id !== editionId) return
    let active = true
    void getExplorerMembership(edition, uid).then(async (access) => {
      const entries = access.joined ? await eventRegistrationService.listMine(editionId) : []
      if (active) setSummary({ scope, ...access, entries })
    }).catch(() => { if (active) { setSummary(null); setAccessErrorScope(scope) } })
    return () => { active = false }
  }, [editionId, edition, uid, scope, state])
  useEffect(() => { const timer = window.setInterval(() => setNow(new Date()), 15000); return () => window.clearInterval(timer) }, [])
  const categories = useMemo(() => [...new Set(events.map((item) => item.category))].sort(), [events])
  const visible = filterExplorerEvents(events, search, category, type).filter(item => !discipline || disciplineMotif(item.category) === discipline)
  const cart = buildRegistrationCart(own?.entries ?? [], editionId, uid ?? '', now, true)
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
  const returnState = { explorerSearch: params.toString(), explorerOrigin: sharedExplorer ? 'shared' : 'edition' }
  const activeEntries = own?.entries.filter(isActiveExplorerEntry) ?? []
  const viewOnly = !own?.joined
  return <div className="space-y-4 sm:space-y-6">
    <ParticipantHero title="Explore events" eyebrow={edition.name} image="/media/tarang-ensemble.webp">
      {own?.joined ? <div className="max-w-sm rounded-xl border border-white/20 bg-public-deep/60 p-3 sm:w-56"><div className="flex items-center justify-between gap-2"><span className="text-sm font-semibold text-white/90">Solo registrations</span><span className="text-lg font-bold tabular-nums">{explorerSoloCount(own.entries)} / 5</span></div><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/20" role="progressbar" aria-label="Solo registrations used" aria-valuemin={0} aria-valuemax={5} aria-valuenow={Math.min(5, explorerSoloCount(own.entries))}><div className="h-full rounded-full bg-festival-cyan" style={{width: Math.min(100, explorerSoloCount(own.entries) * 20) + '%'}} /></div><p className="mt-2 text-xs text-white/90">{Math.max(0, 5 - explorerSoloCount(own.entries))} remaining · Group events separate</p></div> : sharedExplorer ? null : <Link to={base} className="inline-flex min-h-11 items-center rounded-lg border border-white/30 bg-public-deep/50 px-3 text-sm font-bold text-white">Edition details</Link>}
    </ParticipantHero>
    {edition.isTest && <Alert tone="info">Test edition only. {own?.allowed ? 'Your tester access is approved.' : 'Event browsing is open; registration requires organizer-approved access.'}</Alert>}
    {uid && accessErrorScope === scope && <Alert tone="error">Registration access could not be checked. Refresh to try again. You can still browse events.</Alert>}
    {uid && !own && accessErrorScope !== scope && <p role="status" className="text-sm text-text-secondary">Checking registration access…</p>}
    {own?.joined && <ParticipantEditionNav editionId={editionId} current="explore" registrationCount={own ? activeEntries.length : undefined} feeCount={own ? cart.entries.length : undefined}/>}
    {own?.allowed && !own.joined && edition.status === 'REGISTRATION_OPEN' && <Link className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-action px-4 font-bold text-white sm:w-auto" to={base + '/register'}>Join edition</Link>}
    {notice?.scope === scope && <ToastFeedback tone={notice.error ? 'error' : 'success'} message={notice.text} />}
    <section aria-label="Event filters" className="participant-section space-y-2 p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap">
        <div className="relative w-full min-w-0 lg:flex-1">
          <label htmlFor="event-search" className="sr-only">Search events</label>
          <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-text-secondary" fill="none" stroke="currentColor" strokeWidth="1.7"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg>
          <input id="event-search" type="search" value={search} onChange={(e) => filter('q', e.target.value)} placeholder="Find an event…" className="min-h-11 w-full rounded-lg border border-border bg-surface pl-10 pr-3 text-sm text-text-primary" />
        </div>
        <div className="inline-flex shrink-0 rounded-lg border border-border bg-surface p-0.5" aria-label="Entry type">{[['ALL','All'],['INDIVIDUAL','Solo'],['GROUP','Group']].map(([key,label]) => <button key={key} type="button" aria-pressed={type === key} onClick={() => filter('type', key)} className={`min-h-11 rounded-md px-3 text-sm font-semibold ${type === key ? 'bg-primary text-white' : 'text-text-secondary hover:text-primary'}`}>{label}</button>)}</div>
        <div className="min-w-0 flex-1 lg:flex-none">
          <label htmlFor="event-category" className="sr-only">Category</label><select id="event-category" value={category} onChange={(e) => filter('category', e.target.value)} className="min-h-11 w-full max-w-full rounded-lg border border-border bg-surface px-3 text-sm lg:w-44"><option value="ALL">All categories</option>{categories.map((item) => <option key={item}>{item}</option>)}</select>
        </div>
      </div>
      {discipline && <div className="flex flex-wrap items-center gap-2 text-sm"><span className="rounded-lg bg-primary/10 px-3 py-2 font-semibold text-primary">Category: {publicHighlightDisciplines[discipline]}</span><button type="button" className="min-h-11 font-semibold text-primary underline" onClick={() => filter('discipline', '')}>Show all categories</button></div>}
      <div className="flex min-h-11 items-center justify-between gap-2"><p aria-live="polite" className="text-sm text-text-secondary">{hasFilters ? visible.length + ' of ' + events.length : events.length} events</p>{hasFilters && <button type="button" onClick={() => { const next = new URLSearchParams(params); ['q','type','category','view','discipline'].forEach((key) => next.delete(key)); setParams(next, { replace: true }) }} className="min-h-11 text-sm font-semibold text-primary">Clear filters</button>}</div>
    </section>
    {visible.length === 0 ? <Panel className="p-8 text-center">{events.length ? 'No matching events. Try another search or clear filters.' : 'Events will be announced soon.'}</Panel> : <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      {visible.map((item) => {
        const entry = activeEntries.find((registration) => registration.eventId === item.id)
        const available = canEnterEventRegistration(edition, item, now)
        const registrationPath = base + '/events/' + encodeURIComponent(item.id) + '/register'
        const path = sharedExplorer ? '/events/' + encodeURIComponent(editionId) + '/' + encodeURIComponent(item.id) : base + '/events/' + encodeURIComponent(item.id)
        const full = own && item.type === 'INDIVIDUAL' && explorerSoloCount(own.entries) >= 5
        return <article key={item.id} data-discipline={disciplineMotif(item.category)} className="participant-event-card flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-surface transition-colors hover:border-primary/40">
          <div className="flex min-h-[96px] items-start gap-3 p-4 pb-2">
            <DisciplineMark category={item.category} />
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-[0.13em] text-action">{eventDiscipline(item.category)}</p>
              <h2 className="mt-1 break-words text-lg font-bold leading-snug tracking-tight text-text-primary sm:text-xl">{item.name}</h2>
              <p className="mt-1 text-xs font-semibold text-text-secondary">{participationLabel(item)}</p>
            </div>
          </div>
          <div className="space-y-2 px-4 pb-3">
            {(item.genderEligibility === 'MEN' || item.genderEligibility === 'WOMEN' || item.modelRequired) && <p className="text-xs font-semibold text-text-secondary">{[item.genderEligibility === 'MEN' ? 'Men only' : item.genderEligibility === 'WOMEN' ? 'Women only' : '', item.modelRequired ? 'Supporting model required' : ''].filter(Boolean).join(' · ')}</p>}
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-text-secondary">
              <span className="inline-flex items-center gap-1.5"><svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.4"><rect x="3" y="4" width="14" height="13" rx="2"/><path d="M6 2v4m8-4v4M3 8h14"/></svg>{formatEventDateRange(item.startsAt, item.endsAt)}</span>
              <span className="font-semibold text-text-primary">{eventFeeLabel(item.feeAmountPaise)} <span className="font-normal text-text-secondary">{item.type === 'GROUP' ? 'per group' : 'entry fee'}</span></span>
            </div>
            {!viewOnly && <details className="group text-sm"><summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 font-semibold text-primary [&::-webkit-details-marker]:hidden">Event guidelines <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4 shrink-0 group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="m5 7 5 5 5-5"/></svg></summary><div className="space-y-2 whitespace-pre-line break-words pb-2 text-xs leading-5 text-text-secondary">{item.description?.trim() && <p>{item.description}</p>}{item.rules?.trim() && <p className="whitespace-pre-line">{item.rules}</p>}{item.eligibility?.trim() && <p>{item.eligibility}</p>}{item.venue?.trim() && <p>Venue: {item.venue}</p>}{(!item.description?.trim() || !item.rules?.trim() || !item.venue?.trim()) && <p>Further event details will be announced.</p>}<Link to={path} state={returnState} className="inline-flex min-h-11 items-center font-bold text-primary">Full event details</Link></div></details>}
          </div>
          <div className="participant-ticket-divider flex min-h-16 flex-wrap items-center justify-between gap-2 px-4 py-3">
            {viewOnly ? <Link to={path} state={returnState} aria-label={`View details: ${item.name}`} className="inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-border bg-surface px-4 text-sm font-bold text-primary hover:bg-background">View details</Link> : entry && item.maxEntriesPerParticipant === 1 ? <><span className={`text-xs font-semibold ${entry.status === 'CONFIRMED' ? 'text-success' : 'text-warning'}`}>{entry.status === 'CONFIRMED' ? 'Registered' : entry.status === 'PENDING_PAYMENT' ? 'Awaiting payment' : 'Awaiting consent'}</span><Link to={participant + '/registrations/' + entry.id} className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm font-bold text-primary">View entry</Link></> : available && !full && own?.joined && item.type === 'INDIVIDUAL' && !item.modelRequired && item.maxEntriesPerParticipant === 1 ? (pendingEvent === scope + ':' + item.id ? <div className="w-full space-y-2"><p className="text-sm">Confirm your registration for {item.name}?</p>{item.rules && <p className="text-xs text-text-secondary">Review the rules above before confirming.</p>}<button type="button" disabled={busy} onClick={() => void quickRegister(item)} className="min-h-12 w-full rounded-lg bg-action px-3 font-bold text-white hover:bg-action-hover disabled:opacity-50">{busy ? 'Submitting…' : 'Confirm Registration'}</button><button type="button" disabled={busy} onClick={() => setPendingEvent(null)} className="min-h-11 w-full text-sm font-bold text-primary">Cancel</button></div> : <button type="button" disabled={busy} onClick={() => { setPendingEvent(scope + ':' + item.id); setNotice(null) }} className="min-h-12 w-full rounded-lg bg-action px-5 text-sm font-bold text-white hover:bg-action-hover sm:ml-auto sm:w-auto disabled:opacity-50">Register</button>) : available && !full ? <Link to={registrationPath} state={returnState} className="inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-action px-5 text-sm font-bold text-white hover:bg-action-hover sm:ml-auto sm:w-auto">{item.type === 'GROUP' ? 'Register Group' : 'Register'}</Link> : <p className="text-sm font-semibold text-text-secondary">{full ? 'Solo registration limit reached' : eventRegistrationMessage(edition, item, now)}</p>}
          </div>
        </article>
      })}
    </div>}
  </div>
}
