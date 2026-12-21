import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { isBrowsableProgramme } from '@/features/editions/services/PublicEditionService'
import type { Edition } from '@/features/editions/types/edition'
import type { FestivalEvent } from '@/features/events/types/event'
import { eventService } from '@/features/events/services/eventServiceInstance'
import { DisciplineMark } from '@/features/events/components/DisciplineMark'
import { disciplineMotif, eventDiscipline, participationLabel } from '@/features/events/services/eventCardPresentation'
import { eventFeeLabel } from '@/features/events/services/eventExplorer'
import { formatEventDateRange } from '@/features/events/services/eventPresentation'
import { PageContainer } from '@/shared/ui/PageContainer'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'
import { LinkButton } from '@/shared/ui/LinkButton'

export interface PublicEventReader {
  listPublished(editionId: string): Promise<FestivalEvent[]>
}

const PAGE_SIZE = 12

/** Normal public programmes and registration-open test programmes are browsable. */
export function PublicEventShowcase({ editions, featuredEdition, reader = eventService }: {
  editions: Edition[]
  featuredEdition: Edition | null
  reader?: PublicEventReader
}) {
  const publicEditions = editions.filter(isBrowsableProgramme)
  const defaultEdition = publicEditions.find(edition => edition.id === featuredEdition?.id)
    ?? publicEditions.find(edition => !edition.isTest && edition.status === 'REGISTRATION_OPEN')
    ?? publicEditions.find(edition => edition.isTest)
    ?? publicEditions[0]
  const [selectedId, setSelectedId] = useState('')
  const selected = publicEditions.find(edition => edition.id === selectedId) ?? defaultEdition

  return (
    <section id="festival-events" aria-labelledby="festival-events-heading" className="scroll-mt-24 bg-lavender py-14 sm:py-20">
      <PageContainer>
        <div className="flex flex-wrap items-end justify-between gap-5 border-b border-primary/15 pb-6">
          <div className="min-w-0">
            <p className="text-sm font-bold text-action">{selected?.branding.title ?? selected?.name ?? 'Tarang programme'}</p>
            <h2 id="festival-events-heading" className="mt-2 text-4xl font-bold leading-tight tracking-[-0.04em] text-primary sm:text-5xl">Explore the events</h2>
            <p className="mt-3 text-base text-text-secondary">Discover the competitions, find your favourites and explore the event guidelines.</p>
          </div>
          {publicEditions.length > 1 && (
            <label className="w-full text-sm font-semibold text-text-primary sm:w-auto">
              Festival edition
              <select value={selected?.id ?? ''} onChange={event => setSelectedId(event.target.value)} className="mt-1 block min-h-12 w-full max-w-full rounded-lg border border-border bg-surface px-3 text-sm text-text-primary sm:w-64">
                {publicEditions.map(edition => <option key={edition.id} value={edition.id}>{edition.branding.title ?? edition.name}{edition.isTest ? ' (Test edition)' : ''}</option>)}
              </select>
            </label>
          )}
        </div>
        {selected?.isTest && <p role="note" className="mt-4 rounded-lg border border-border bg-surface p-4 text-sm text-text-secondary"><strong className="text-primary">Test edition.</strong> Browse freely; test registrations require organizer-approved access. These are not official festival registrations.</p>}
        {selected ? <EditionProgramme key={selected.id} edition={selected} reader={reader} /> : <p className="mt-6 rounded-xl border border-border bg-surface p-6 text-text-secondary">Events will appear here when a public festival edition is announced.</p>}
      </PageContainer>
    </section>
  )
}

function EditionProgramme({ edition, reader }: { edition: Edition; reader: PublicEventReader }) {
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [events, setEvents] = useState<FestivalEvent[]>([])
  const [revision, setRevision] = useState(0)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [type, setType] = useState<'ALL' | 'INDIVIDUAL' | 'GROUP'>('ALL')
  const [limit, setLimit] = useState(PAGE_SIZE)
  useEffect(() => {
    let active = true
    setState('loading')
    void reader.listPublished(edition.id).then(items => {
      if (!active) return
      setEvents(items.filter(item => item.editionId === edition.id && item.status === 'PUBLISHED')
        .sort((a, b) => eventDiscipline(a.category).localeCompare(eventDiscipline(b.category)) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id)))
      setState('ready')
    }).catch(() => { if (active) setState('error') })
    return () => { active = false }
  }, [edition.id, reader, revision])
  const categories = [...new Set(events.map(event => eventDiscipline(event.category)))].sort()
  const term = search.trim().toLocaleLowerCase()
  const visible = events.filter(event => (!category || eventDiscipline(event.category) === category)
    && (type === 'ALL' || event.type === type)
    && (!term || [event.name, event.category, event.code, event.description].some(value => value.toLocaleLowerCase().includes(term))))
  const basePath = '/editions/' + encodeURIComponent(edition.id) + '/events'

  if (state === 'loading') return <div className="mt-8 rounded-xl border border-border bg-surface p-6"><LoadingIndicator label="Loading public events" /></div>
  if (state === 'error') return <div role="alert" className="mt-8 rounded-xl border border-border bg-surface p-6"><p>Events could not be loaded right now.</p><button type="button" onClick={() => setRevision(value => value + 1)} className="mt-2 min-h-11 font-bold text-primary underline">Try again</button></div>
  if (!events.length) return <p className="mt-6 rounded-xl border border-border bg-surface p-6 text-text-secondary">Events for this edition will be announced soon.</p>

  function clearFilters() { setSearch(''); setCategory(''); setType('ALL'); setLimit(PAGE_SIZE) }
  return (
    <div className="mt-6">
      <div className="grid gap-3 rounded-xl border border-border bg-surface p-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.65fr)_auto]">
        <label className="min-w-0"><span className="sr-only">Search festival events</span><input type="search" value={search} onChange={event => { setSearch(event.target.value); setLimit(PAGE_SIZE) }} placeholder="Search events…" className="min-h-12 w-full rounded-lg border border-border bg-background px-4 text-sm text-text-primary" /></label>
        <label className="min-w-0"><span className="sr-only">Event category</span><select value={category} onChange={event => { setCategory(event.target.value); setLimit(PAGE_SIZE) }} className="min-h-12 w-full rounded-lg border border-border bg-background px-3 text-sm text-text-primary"><option value="">All categories</option>{categories.map(item => <option key={item}>{item}</option>)}</select></label>
        <div role="group" aria-label="Entry type" className="grid grid-cols-3 rounded-lg bg-background p-1 sm:col-span-2 lg:col-span-1">
          {([['ALL', 'All'], ['INDIVIDUAL', 'Solo'], ['GROUP', 'Group']] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={type === value} onClick={() => { setType(value); setLimit(PAGE_SIZE) }} className={`min-h-11 rounded-md px-4 text-sm font-bold ${type === value ? 'bg-primary text-white' : 'text-text-secondary hover:text-primary'}`}>{label}</button>)}
        </div>
      </div>
      <div className="my-4 flex flex-wrap items-center justify-between gap-2 text-sm"><p aria-live="polite" className="font-semibold text-text-secondary">{visible.length === events.length ? `${events.length} events` : `${visible.length} of ${events.length} events`}</p>{(search || category || type !== 'ALL') && <button type="button" className="min-h-11 font-semibold text-primary" onClick={clearFilters}>Clear filters</button>}</div>
      {visible.length ? (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-label="Published festival events">
          {visible.slice(0, limit).map(event => <li key={event.id} className="min-w-0">
            <Link to={basePath + '/' + encodeURIComponent(event.id)} aria-label={`View event: ${event.name}`} data-discipline={disciplineMotif(event.category)} className="public-programme-card group flex h-full min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-surface transition-colors hover:border-primary/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
              <div className="public-programme-mark flex items-center justify-between gap-2 px-4 py-3">
                <DisciplineMark category={event.category} />
                <span className="rounded-full bg-surface px-3 py-1 text-xs font-bold text-primary">{event.type === 'GROUP' ? 'Group' : 'Solo'}</span>
              </div>
              <div className="flex flex-1 flex-col gap-4 px-4 pb-4 pt-3">
                <div className="flex-1"><p className="break-words text-xs font-bold uppercase tracking-wider text-action">{eventDiscipline(event.category)}</p>
                <h3 className="mt-2 break-words text-xl font-bold leading-snug tracking-tight text-primary">{event.name}</h3>
                {event.type === 'GROUP' && <p className="mt-1 text-xs text-text-secondary">{participationLabel(event).replace('Group · ', '')}</p>}
                {event.genderEligibility && event.genderEligibility !== 'OPEN' && <p className="mt-1 text-xs text-text-secondary">{event.genderEligibility === 'MEN' ? 'Men only' : 'Women only'}</p>}
                {event.startsAt && <p className="mt-2 text-xs text-text-secondary">{formatEventDateRange(event.startsAt, event.endsAt)}</p>}
                {event.modelRequired && <p className="mt-1 text-xs text-text-secondary">Supporting model required</p>}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <span className="text-sm font-bold text-text-primary">{eventFeeLabel(event.feeAmountPaise)}<span className="ml-1 text-xs font-normal text-text-secondary">{event.type === 'GROUP' ? 'per group' : 'entry fee'}</span></span>
                  <span className="text-sm font-bold text-primary group-hover:underline">View event</span>
                </div>
              </div>
            </Link>
          </li>)}
        </ul>
      ) : <p className="rounded-xl border border-border bg-surface p-6 text-text-secondary">No events match these filters.</p>}
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {visible.length > limit && <button type="button" onClick={() => setLimit(value => value + PAGE_SIZE)} className="min-h-12 rounded-xl border border-border bg-surface px-5 text-sm font-bold text-primary hover:bg-background">Show more events ({Math.min(limit, visible.length)} of {visible.length} shown)</button>}
        <LinkButton to={basePath}>Browse full programme</LinkButton>
      </div>
    </div>
  )
}
