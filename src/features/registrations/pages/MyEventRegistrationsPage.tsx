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
  return <div className="space-y-7"><header><p className="text-xs font-bold uppercase tracking-[0.2em] text-action">Participant workspace</p><h1 className="mt-2 text-4xl font-bold text-primary">My Registrations</h1><p className="mt-3 text-text-secondary">Track your entries, group invitations and payments.</p><nav className="mt-4 flex flex-wrap gap-4" aria-label="Edition navigation"><Link className="inline-flex min-h-11 items-center font-bold text-primary" to={`/editions/${editionId}/events`}>← Explore events</Link><Link className="inline-flex min-h-11 items-center font-bold text-primary" to={`/participant/editions/${editionId}/cart`}>Registration Summary →</Link></nav></header>{items.length === 0 ? <Panel className="p-10 text-center"><h2 className="text-xl font-bold">No event registrations yet</h2><Link className="mt-4 inline-flex min-h-11 items-center font-bold text-primary" to={`/editions/${editionId}/events`}>Explore published events →</Link></Panel> : <div className="grid gap-4">{items.map((item) => <Link key={item.id} to={`/participant/editions/${editionId}/registrations/${item.id}`} className="rounded-panel border border-border bg-surface p-5 shadow-panel transition hover:border-primary/30"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase text-text-secondary">{item.origin === 'COMPANY' ? 'Company entry' : item.type} · {item.participantIds.length} participant{item.participantIds.length === 1 ? '' : 's'}</p><h2 className="mt-2 text-xl font-bold text-primary">{item.eventNameSnapshot}</h2><p className="mt-2 text-sm text-text-secondary">{item.companyNameSnapshot}</p><p className="mt-2 text-xs font-semibold uppercase text-action">{item.status === 'PENDING_MEMBER_CONFIRMATION' ? 'Consent response may be required' : item.paymentResponsibility.type === 'COMPANY' ? 'Company payment' : 'Self-paid registration'}</p></div><RegistrationStatusBadge status={item.status} /></div></Link>)}</div>}</div>
}
