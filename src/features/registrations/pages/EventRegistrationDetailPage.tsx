import { WithdrawalDialog } from '../components/WithdrawalDialog'
import { formatRegistrationDeadline } from '../services/registrationDeadline'
import { ParticipantHero } from '@/features/participant/components/ParticipantHero'
import { ParticipantEditionNav } from '@/features/participant/components/ParticipantEditionNav'
import { useToast } from '@/shared/ui/toastContext'
import { ToastFeedback } from '@/shared/ui/ToastFeedback'
import { isVisibleRegistration } from '../services/registrationVisibility'
import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'
import { Panel } from '@/shared/ui/Panel'
import { ManageGroupRoster } from '../components/ManageGroupRoster'
import { RegistrationStatusBadge } from '../components/RegistrationStatusBadge'
import { eventRegistrationErrorMessage, type EventRegistrationService } from '../services/EventRegistrationService'
import { eventRegistrationService } from '../services/eventRegistrationServiceInstance'
import type { EventRegistration } from '../types/eventRegistration'

interface EventRegistrationDetailPageProps { registrationGateway?: Pick<EventRegistrationService, 'listMine' | 'respond' | 'cancel'> }

export function EventRegistrationDetailPage({ registrationGateway = eventRegistrationService }: EventRegistrationDetailPageProps = {}) {
  const notify = useToast()
  const { editionId = '', registrationId = '' } = useParams(); const { session } = useAuth(); const [item, setItem] = useState<EventRegistration | null>(null); const [state, setState] = useState<'LOADING' | 'READY' | 'NOT_FOUND' | 'ERROR'>('LOADING'); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [confirm, setConfirm] = useState(false)
  useEffect(() => { let active = true; void registrationGateway.listMine(editionId).then((items) => { if (!active) return; const found = items.find((entry) => entry.id === registrationId && isVisibleRegistration(entry)) ?? null; setItem(found); setState(found ? 'READY' : 'NOT_FOUND') }).catch(() => active && setState('ERROR')); return () => { active = false } }, [editionId, registrationId, registrationGateway])
  if (session.status !== 'AUTHENTICATED') return null
  if (state === 'LOADING') return <Panel className="p-10"><LoadingIndicator label="Loading registration" /></Panel>
  if (state === 'NOT_FOUND') return <Alert tone="info">This registration is unavailable.</Alert>
  if (state === 'ERROR' || !item) return <Alert tone="error">Registration details could not be loaded.</Alert>
  const invited = item.status === 'PENDING_MEMBER_CONFIRMATION' && item.pendingParticipantIds.includes(session.firebaseUser.uid)
  const cancellable = item.origin === 'PARTICIPANT' && item.initiatorUserId === session.firebaseUser.uid && ['PENDING_MEMBER_CONFIRMATION', 'PENDING_PAYMENT'].includes(item.status)
  async function mutate(action: () => Promise<EventRegistration>) { setBusy(true); setError(''); try { const updated = await action(); if (!isVisibleRegistration(updated)) { setItem(null); setState('NOT_FOUND'); notify('warning', 'This registration is no longer available.') } else { setItem(updated); notify('success', 'Registration updated.') } } catch (cause) { setError(eventRegistrationErrorMessage(cause)) } finally { setBusy(false) } }
  return <div className="mx-auto max-w-5xl space-y-4 sm:space-y-6"><ParticipantHero title={item.eventNameSnapshot} eyebrow={item.origin === 'COMPANY' ? 'Company event entry' : 'Event registration'}/><ParticipantEditionNav editionId={editionId} current="registrations" /><Panel className="participant-accent-line p-4 sm:p-8"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-bold text-primary">Entry details</h2><RegistrationStatusBadge status={item.status} /></div><dl className="mt-6 grid gap-5 border-y border-border py-6 sm:grid-cols-2"><div><dt className="text-xs font-bold uppercase text-text-secondary">Company</dt><dd className="mt-1 font-semibold">{item.companyNameSnapshot}</dd></div><div><dt className="text-xs font-bold uppercase text-text-secondary">Entry</dt><dd className="mt-1 font-semibold">{item.type === 'GROUP' ? 'Group entry' : 'Solo entry'}</dd></div><div><dt className="text-xs font-bold uppercase text-text-secondary">Fee</dt><dd className="mt-1 font-semibold">{item.amountPaise === 0 ? 'Free' : new Intl.NumberFormat('en-IN', { style: 'currency', currency: item.currency }).format(item.amountPaise / 100)}</dd></div><div><dt className="text-xs font-bold uppercase text-text-secondary">Payment responsibility</dt><dd className="mt-1 font-semibold">{item.paymentResponsibility.type === 'COMPANY' ? 'Company consolidated payment' : 'Participant'}</dd></div></dl>{item.status === 'PENDING_PAYMENT' && <div className="mt-5"><Alert tone="info">{item.origin === 'COMPANY' ? 'Your company is responsible for consolidated payment.' : 'Online payment is not available yet.'} This entry is not confirmed and expires at {formatRegistrationDeadline(item.expiresAt)}.</Alert></div>}{invited && <div className="mt-6"><h2 className="text-xl font-bold">Consent required</h2><p className="mt-2 text-sm text-text-secondary">Review this {item.type.toLowerCase()} entry and respond before {formatRegistrationDeadline(item.expiresAt)}. You can only respond for your own account.</p><div className="mt-4 flex flex-wrap gap-3"><Button className="flex-1 sm:flex-none" isLoading={busy} onClick={() => void mutate(() => registrationGateway.respond(editionId, item.id, 'ACCEPT', item.origin))}>Accept entry</Button><Button className="flex-1 sm:flex-none" variant="secondary" disabled={busy} onClick={() => void mutate(() => registrationGateway.respond(editionId, item.id, 'DECLINE', item.origin))}>Decline</Button></div></div>}{cancellable && <div className="mt-6 border-t border-border pt-6"><Button className="w-full sm:w-auto" variant="ghost" disabled={busy} onClick={() => setConfirm(true)}>Withdraw Registration</Button></div>}{confirm && cancellable && <WithdrawalDialog eventName={item.eventNameSnapshot} busy={busy} onClose={() => setConfirm(false)} onConfirm={() => void mutate(() => registrationGateway.cancel(editionId, item.id)).finally(() => setConfirm(false))} />}{error && <ToastFeedback tone="error" message={error} />}</Panel>{item.type === 'GROUP' && item.origin === 'PARTICIPANT' && item.initiatorUserId === session.firebaseUser.uid && <ManageGroupRoster key={editionId + ':' + item.id + ':' + session.firebaseUser.uid + ':' + item.status} editionId={editionId} registrationId={item.id} />}</div>
}
