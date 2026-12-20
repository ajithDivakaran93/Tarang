import { ParticipantHero } from '@/features/participant/components/ParticipantHero'
import { ParticipantEditionNav } from '@/features/participant/components/ParticipantEditionNav'
import { isVisibleRegistration } from '../services/registrationVisibility'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Alert } from '@/shared/ui/Alert'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'
import { Panel } from '@/shared/ui/Panel'
import { RegistrationStatusBadge } from '../components/RegistrationStatusBadge'
import type { EventRegistrationService } from '../services/EventRegistrationService'
import { eventRegistrationService } from '../services/eventRegistrationServiceInstance'
import type { EventRegistration } from '../types/eventRegistration'

interface MyEventRegistrationsPageProps { registrationReader?: Pick<EventRegistrationService, 'listMine'> }

export function MyEventRegistrationsPage({ registrationReader = eventRegistrationService }: MyEventRegistrationsPageProps = {}) {
  const { editionId = '' } = useParams()
  const [items, setItems] = useState<EventRegistration[]>([])
  const [state, setState] = useState<'LOADING' | 'READY' | 'ERROR'>('LOADING')
  useEffect(() => { let active = true; setState('LOADING'); void registrationReader.listMine(editionId).then((value) => { if (active) { setItems(value.filter(isVisibleRegistration)); setState('READY') } }).catch(() => active && setState('ERROR')); return () => { active = false } }, [editionId, registrationReader])
  if (state === 'LOADING') return <Panel className="p-10"><LoadingIndicator label="Loading your event registrations" /></Panel>
  if (state === 'ERROR') return <Alert tone="error">Your event registrations could not be loaded.</Alert>
  return <div className="space-y-4 sm:space-y-6">
    <ParticipantHero title="My Registrations" description="Track your entries, group invitations and payments." />
    <ParticipantEditionNav editionId={editionId} current="registrations"/>
    {items.length === 0 ? <Panel className="p-6 text-center sm:p-10"><h2 className="text-xl font-bold">No event registrations yet</h2><Link className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-action px-4 font-bold text-white sm:w-auto" to={`/editions/${editionId}/events`}>Explore published events</Link></Panel> :
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="Your event registrations">{items.map(item => <li key={item.id}>
        <Link to={`/participant/editions/${editionId}/registrations/${item.id}`} className="participant-ticket block h-full overflow-hidden rounded-xl border-y border-r border-border transition hover:border-primary/40">
          <div className="p-4"><div className="min-w-0"><p className="text-xs font-semibold text-text-secondary">{item.origin === 'COMPANY' ? 'Company entry' : item.type === 'GROUP' ? 'Group entry' : 'Solo entry'} · {item.participantIds.length} participant{item.participantIds.length === 1 ? '' : 's'}</p><h2 className="mt-1 break-words text-lg font-bold leading-snug text-primary">{item.eventNameSnapshot}</h2><p className="mt-1 break-words text-sm text-text-secondary">{item.companyNameSnapshot}</p><div className="mt-3"><RegistrationStatusBadge status={item.status}/></div></div></div>
          <div className="participant-ticket-divider flex min-h-12 flex-wrap items-center justify-between gap-2 px-4 py-2"><p className="text-xs font-semibold text-text-secondary">{item.status === 'PENDING_MEMBER_CONFIRMATION' ? 'Consent response may be required' : item.paymentResponsibility.type === 'COMPANY' ? 'Company payment' : 'Self-paid registration'}</p><span className="text-sm font-bold text-primary">View entry</span></div>
        </Link>
      </li>)}</ul>}
  </div>
}
