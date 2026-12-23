import { formatRegistrationDeadline } from '@/features/registrations/services/registrationDeadline'
import { Link } from 'react-router-dom'
import type { Edition } from '@/features/editions/types/edition'
import type { EditionMembership } from '@/features/membership/types/membership'
import type { FestivalEvent } from '@/features/events/types/event'
import { DisciplineMark } from '@/features/events/components/DisciplineMark'
import { RegistrationStatusBadge } from '@/features/registrations/components/RegistrationStatusBadge'
import type { buildParticipantDashboard } from '../services/participantDashboard'
import { ParticipantEditionNav } from './ParticipantEditionNav'

type RosterState = 'incomplete' | 'complete' | 'unknown' | 'legacy'
interface Props {
  edition: Edition
  membership: EditionMembership
  data: ReturnType<typeof buildParticipantDashboard>
  events: FestivalEvent[]
  rosters: Record<string, RosterState>
  scheduleUnavailable: boolean
  uid: string
}

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })
const action = 'inline-flex min-h-11 items-center justify-center rounded-lg bg-action px-4 py-2 text-sm font-bold text-white hover:bg-action-hover'
const quiet = 'inline-flex min-h-11 items-center justify-center rounded-lg border border-border bg-surface px-3 text-sm font-bold text-primary hover:border-primary/40'

export function ParticipantDashboardContent({ edition, membership, data, events, rosters, scheduleUnavailable, uid }: Props) {
  const base = '/editions/' + encodeURIComponent(edition.id)
  const participant = '/participant/editions/' + encodeURIComponent(edition.id)
  const eventById = new Map(events.map(event => [event.id, event]))
  const incomplete = data.active.filter(entry => rosters[entry.id] === 'incomplete')
  const rosterUnknown = data.active.some(entry => entry.type === 'GROUP' && entry.origin === 'PARTICIPANT' && entry.initiatorUserId === uid && ['CONFIRMED', 'PENDING_PAYMENT'].includes(entry.status) && (!rosters[entry.id] || rosters[entry.id] === 'unknown'))

  return <div className="space-y-4 sm:space-y-6">
    <ParticipantEditionNav editionId={edition.id} current="dashboard" registrationCount={data.active.length} feeCount={data.payable.entries.length} />

    <section aria-label="Your festival pass" className="participant-ticket overflow-hidden rounded-xl border-y border-r border-border">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wider text-text-secondary">Tarang ID</p>
          <p className="break-words text-xl font-bold tracking-tight text-primary">{membership.tarangId}</p>
          <p className="mt-0.5 break-words text-sm text-text-secondary">{membership.companyNameSnapshot}</p>
        </div>
        <span className="rounded-lg bg-success/10 px-3 py-2 text-xs font-bold text-success">Edition joined</span>
      </div>
    </section>

    <section aria-labelledby="dashboard-registrations" className="participant-section overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 pb-3 pt-4 sm:px-6 sm:pt-5">
        <h2 id="dashboard-registrations" className="text-xl font-bold tracking-tight text-primary sm:text-2xl">My Registrations</h2>
        <Link className={quiet} to={participant + '/events'}>View all</Link>
      </div>
      <dl className="mx-4 grid grid-cols-2 divide-x-0 overflow-hidden rounded-xl border border-border bg-background sm:mx-6 sm:grid-cols-4 sm:divide-x sm:divide-border">
        {[
          ['Active entries', String(data.active.length)],
          ['Solo events', data.solo + ' / 5'],
          ['Group events', String(data.groups)],
          ['Confirmed', String(data.confirmed.length)],
        ].map(([label, value], i) => <div key={label} className={`min-w-0 px-3 py-3 sm:px-4 ${i % 2 ? 'border-l border-border sm:border-l-0' : ''} ${i >= 2 ? 'border-t border-border sm:border-t-0' : ''}`}>
          <dt className="text-xs font-semibold text-text-secondary">{label}</dt><dd className="mt-1 text-2xl font-bold tabular-nums tracking-tight text-primary">{value}</dd>
        </div>)}
      </dl>
      {data.active.length ? <ul className="mx-4 mt-3 divide-y divide-border sm:mx-6 xl:grid xl:grid-cols-2 xl:gap-x-6 xl:divide-y-0" aria-label="Active event entries">
        {data.active.map(entry => <li key={entry.id} className="xl:border-b xl:border-border">
          <Link to={participant + '/registrations/' + encodeURIComponent(entry.id)} className="grid min-h-16 grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-2 rounded-lg py-3 hover:bg-primary/5 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center">
            <DisciplineMark category={eventById.get(entry.eventId)?.category ?? ''} />
            <div className="min-w-0 flex-1"><p className="break-words font-bold leading-snug text-primary">{entry.eventNameSnapshot}</p><p className="mt-1 text-xs leading-relaxed text-text-secondary">{entry.type === 'GROUP' ? 'Group' : 'Solo'}{entry.origin === 'COMPANY' ? ' · Company entry' : ''}{rosters[entry.id] === 'incomplete' ? ' · Member details incomplete' : rosters[entry.id] === 'complete' ? ' · Member details complete' : ''}</p></div>
            <div className="col-start-2 min-w-0 sm:col-start-3"><RegistrationStatusBadge status={entry.status}/></div>
          </Link>
        </li>)}
      </ul> : <div className="px-4 py-5 sm:px-6"><p className="font-semibold">No active registrations yet.</p><p className="mt-1 text-sm text-text-secondary">Pick an event from the festival programme to get started.</p></div>}
      <div className="participant-ticket-divider px-4 py-4 sm:px-6"><Link className={action + ' w-full sm:w-auto'} to={base + '/events'}>Explore events</Link></div>
    </section>

    <div className="grid min-w-0 gap-4 sm:gap-6 xl:grid-cols-[repeat(auto-fit,minmax(min(100%,24rem),1fr))]">
    {(incomplete.length > 0 || data.invitations.length > 0 || rosterUnknown) && <section aria-labelledby="dashboard-actions" className="participant-section p-4 sm:p-6">
      <h2 id="dashboard-actions" className="text-xl font-bold text-primary">Member details & invitations</h2>
      <div className="mt-2 divide-y divide-border">
        {incomplete.map(entry => <Link key={entry.id} className="flex min-h-14 flex-wrap items-center justify-between gap-2 py-3 text-sm" to={participant + '/registrations/' + encodeURIComponent(entry.id)}><span className="font-semibold">{entry.eventNameSnapshot}</span><span className="font-bold text-action">Manage members</span></Link>)}
        {data.invitations.map(entry => <Link key={entry.id} className="flex min-h-14 flex-wrap items-center justify-between gap-2 py-3 text-sm" to={participant + '/registrations/' + encodeURIComponent(entry.id)}><span className="font-semibold">{entry.eventNameSnapshot}</span><span className="font-bold text-action">Respond to invitation</span></Link>)}
      </div>
      {rosterUnknown && <p className="mt-2 text-sm text-text-secondary">Some group member details have not been checked.</p>}
    </section>}

    <section aria-labelledby="dashboard-schedule" className="participant-section p-4 sm:p-6">
      <h2 id="dashboard-schedule" className="text-xl font-bold tracking-tight text-primary">Upcoming confirmed events</h2>
      {scheduleUnavailable && <p className="mt-3 text-sm text-text-secondary">Schedule could not be loaded. Refresh to try again.</p>}
      {!scheduleUnavailable && !data.upcoming.length && <p className="mt-3 text-sm text-text-secondary">No upcoming confirmed events with announced start times.</p>}
      <div className="mt-2 divide-y divide-border">{data.upcoming.map(event => <Link key={event.id} to={base + '/events/' + encodeURIComponent(event.id)} className="flex min-h-14 items-start gap-3 rounded-lg py-3 hover:bg-primary/5"><DisciplineMark category={event.category}/><div className="min-w-0"><p className="break-words font-bold text-primary">{event.name}</p><p className="mt-1 text-sm text-text-secondary">{date.format(event.startsAt!)} IST · {event.venue || 'Venue pending'}</p></div></Link>)}</div>
    </section>

    </div>

    <section aria-labelledby="dashboard-fees" className="participant-section overflow-hidden">
      <div className="px-4 py-4 sm:px-6 sm:py-5"><h2 id="dashboard-fees" className="text-xl font-bold tracking-tight text-primary">Registration fees</h2><div className="mt-3 flex flex-wrap items-baseline justify-between gap-2"><p className="text-sm font-semibold text-text-secondary">Total pending payment</p><p className="text-3xl font-bold tabular-nums tracking-tight text-primary">{money.format(data.payable.totalAmountPaise / 100)}</p></div><p className="mt-1 text-sm text-text-secondary">{data.payable.entries.length} self-paid {data.payable.entries.length === 1 ? 'entry' : 'entries'} awaiting payment.</p>
      {data.earliestDeadline && <p className="mt-3 rounded-lg bg-warning/10 px-3 py-2 text-sm font-semibold text-warning">Next deadline: {formatRegistrationDeadline(data.earliestDeadline)}</p>}<p className="mt-3 text-xs text-text-secondary">Review payment options on Registration Fees.</p></div>
      <div className="participant-ticket-divider px-4 py-4 sm:px-6"><Link className={quiet + ' w-full sm:w-auto'} to={participant + '/cart'}>Registration Fees</Link></div>
    </section>
  </div>
}
