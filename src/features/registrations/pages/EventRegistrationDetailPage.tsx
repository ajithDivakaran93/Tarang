import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'
import { Panel } from '@/shared/ui/Panel'
import { RegistrationStatusBadge } from '../components/RegistrationStatusBadge'
import { eventRegistrationErrorMessage, type EventRegistrationService } from '../services/EventRegistrationService'
import { eventRegistrationService } from '../services/eventRegistrationServiceInstance'
import type { EventRegistration } from '../types/eventRegistration'

interface EventRegistrationDetailPageProps { registrationGateway?: Pick<EventRegistrationService, 'listMine' | 'respond' | 'cancel'> }

export function EventRegistrationDetailPage({ registrationGateway = eventRegistrationService }: EventRegistrationDetailPageProps = {}) {
  const { editionId = '', registrationId = '' } = useParams(); const { session } = useAuth(); const [item, setItem] = useState<EventRegistration | null>(null); const [state, setState] = useState<'LOADING' | 'READY' | 'NOT_FOUND' | 'ERROR'>('LOADING'); const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  useEffect(() => { let active = true; void registrationGateway.listMine(editionId).then((items) => { if (!active) return; const found = items.find((entry) => entry.id === registrationId) ?? null; setItem(found); setState(found ? 'READY' : 'NOT_FOUND') }).catch(() => active && setState('ERROR')); return () => { active = false } }, [editionId, registrationId, registrationGateway])
  if (session.status !== 'AUTHENTICATED') return null
  if (state === 'LOADING') return <Panel className="p-10"><LoadingIndicator label="Loading registration" /></Panel>
  if (state === 'NOT_FOUND') return <Alert tone="info">This registration is unavailable.</Alert>
  if (state === 'ERROR' || !item) return <Alert tone="error">Registration details could not be loaded.</Alert>
  const invited = item.status === 'PENDING_MEMBER_CONFIRMATION' && item.pendingParticipantIds.includes(session.firebaseUser.uid)
  const cancellable = item.initiatorUserId === session.firebaseUser.uid && ['PENDING_MEMBER_CONFIRMATION', 'PENDING_PAYMENT'].includes(item.status)
  async function mutate(action: () => Promise<EventRegistration>) { setBusy(true); setError(''); try { setItem(await action()) } catch (cause) { setError(eventRegistrationErrorMessage(cause)) } finally { setBusy(false) } }
  return <div className="space-y-6"><Link className="inline-flex min-h-11 items-center font-bold text-primary" to={`/participant/editions/${editionId}/events`}>← My events</Link><Panel className="p-6 sm:p-9"><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase text-action">Event registration</p><h1 className="mt-2 text-3xl font-bold text-primary">{item.eventNameSnapshot}</h1></div><RegistrationStatusBadge status={item.status} /></div><dl className="mt-6 grid gap-5 border-y border-border py-6 sm:grid-cols-2"><div><dt className="text-xs font-bold uppercase text-text-secondary">Company</dt><dd className="mt-1 font-semibold">{item.companyNameSnapshot}</dd></div><div><dt className="text-xs font-bold uppercase text-text-secondary">Participants</dt><dd className="mt-1 font-semibold">{item.participantTarangIds.join(', ')}</dd></div><div><dt className="text-xs font-bold uppercase text-text-secondary">Fee</dt><dd className="mt-1 font-semibold">{item.amountPaise === 0 ? 'Free' : new Intl.NumberFormat('en-IN', { style: 'currency', currency: item.currency }).format(item.amountPaise / 100)}</dd></div><div><dt className="text-xs font-bold uppercase text-text-secondary">Payment</dt><dd className="mt-1 font-semibold">{item.paymentStatus.replaceAll('_', ' ')}</dd></div></dl>{item.status === 'PENDING_PAYMENT' && <div className="mt-5"><Alert tone="info">Payment checkout is not active yet. This entry is not confirmed and expires at {item.expiresAt?.toLocaleString('en-IN') ?? 'the server deadline'}.</Alert></div>}{invited && <div className="mt-6"><h2 className="text-xl font-bold">Respond to invitation</h2><p className="mt-2 text-sm text-text-secondary">Accept only if you consent to join this group entry.</p><div className="mt-4 flex flex-wrap gap-3"><Button isLoading={busy} onClick={() => void mutate(() => registrationGateway.respond(editionId, item.id, 'ACCEPT'))}>Accept invitation</Button><Button variant="secondary" disabled={busy} onClick={() => void mutate(() => registrationGateway.respond(editionId, item.id, 'DECLINE'))}>Decline</Button></div></div>}{cancellable && <div className="mt-6 border-t border-border pt-6"><Button variant="danger" isLoading={busy} onClick={() => void mutate(() => registrationGateway.cancel(editionId, item.id))}>Cancel pending registration</Button></div>}{error && <div className="mt-4"><Alert tone="error">{error}</Alert></div>}</Panel></div>
}
