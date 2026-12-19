import { ParticipantHero } from '@/features/participant/components/ParticipantHero'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { authPathFor, profilePathFor } from '@/features/auth/routing/sessionRedirect'
import { SessionLoading } from '@/features/auth/components/SessionLoading'
import { publicEditionService } from '@/features/editions/services/publicEditionServiceInstance'
import { getRegistrationAvailability, registrationStatusMessage } from '@/features/editions/services/publicEditionPresentation'
import type { Edition } from '@/features/editions/types/edition'
import { Alert } from '@/shared/ui/Alert'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'
import { Panel } from '@/shared/ui/Panel'
import { StatusBadge } from '@/shared/ui/StatusBadge'
import { CompanySelectionEntryState } from '../components/CompanySelectionEntryState'
import { membershipService } from '../services/membershipServiceInstance'
import { participantRegistrationService } from '../services/participantRegistrationServiceInstance'
import type { ParticipantRegistrationGateway } from '../services/ParticipantRegistrationService'
import type { EditionMembership } from '../types/membership'

interface EditionReader { getById(id: string): Promise<Edition | null> }
interface MembershipReader { getOwnMembership(editionId: string, userId: string): Promise<EditionMembership | null> }

type EditionState =
  | { status: 'LOADING' }
  | { status: 'READY'; edition: Edition }
  | { status: 'NOT_FOUND' }
  | { status: 'ERROR' }

type MembershipState =
  | { status: 'IDLE' | 'LOADING' }
  | { status: 'READY'; membership: EditionMembership | null }
  | { status: 'ERROR' }

export function EditionRegistrationEntryPage({
  editionReader = publicEditionService,
  membershipReader = membershipService,
  registrationService = participantRegistrationService,
}: {
  editionReader?: EditionReader
  membershipReader?: MembershipReader
  registrationService?: ParticipantRegistrationGateway
}) {
  const { editionId = '' } = useParams()
  const { session } = useAuth()
  const [editionState, setEditionState] = useState<EditionState>({ status: 'LOADING' })
  const [membershipState, setMembershipState] = useState<MembershipState>({ status: 'IDLE' })
  const membershipScopeRef = useRef('')
  membershipScopeRef.current = session.status === 'AUTHENTICATED' && editionState.status === 'READY'
    ? `${editionState.edition.id}:${session.firebaseUser.uid}`
    : ''

  async function refreshMembership(editionIdToRefresh: string, userId: string) {
    const scope = `${editionIdToRefresh}:${userId}`
    if (membershipScopeRef.current !== scope) return false
    try {
      const membership = await membershipReader.getOwnMembership(editionIdToRefresh, userId)
      if (membershipScopeRef.current !== scope) return false
      setMembershipState({ status: 'READY', membership })
      return membership !== null
    } catch {
      if (membershipScopeRef.current === scope) setMembershipState({ status: 'ERROR' })
      return false
    }
  }

  useEffect(() => {
    let active = true
    setEditionState({ status: 'LOADING' })
    void editionReader.getById(editionId)
      .then((edition) => active && setEditionState(edition ? { status: 'READY', edition } : { status: 'NOT_FOUND' }))
      .catch(() => active && setEditionState({ status: 'ERROR' }))
    return () => { active = false }
  }, [editionId, editionReader])

  useEffect(() => {
    if (session.status !== 'AUTHENTICATED' || editionState.status !== 'READY') {
      setMembershipState({ status: 'IDLE' })
      return
    }
    let active = true
    setMembershipState({ status: 'LOADING' })
    void membershipReader.getOwnMembership(editionState.edition.id, session.firebaseUser.uid)
      .then((membership) => active && setMembershipState({ status: 'READY', membership }))
      .catch(() => active && setMembershipState({ status: 'ERROR' }))
    return () => { active = false }
  }, [editionState, membershipReader, session])

  if (editionState.status === 'LOADING') return <Panel className="flex min-h-64 items-center justify-center p-8"><LoadingIndicator label="Preparing registration entry" /></Panel>
  if (editionState.status === 'ERROR') return <Alert tone="error">Registration information could not be loaded.</Alert>
  if (editionState.status === 'NOT_FOUND') return <Alert tone="info">This public edition is unavailable or does not exist.</Alert>

  const { edition } = editionState
  const returnPath = `/editions/${encodeURIComponent(edition.id)}/register`
  const registrationOpen = getRegistrationAvailability(edition.status) === 'OPEN'

  if (registrationOpen) {
    if (session.status === 'AUTH_LOADING' || session.status === 'GLOBAL_USER_LOADING') return <SessionLoading />
    if (session.status === 'UNAUTHENTICATED') return <Navigate to={authPathFor(returnPath)} replace />
    if (session.status === 'PROFILE_INCOMPLETE') return <Navigate to={profilePathFor(returnPath)} replace />
    if (session.status === 'ACCOUNT_UNAVAILABLE') return <Navigate to="/account-unavailable" replace />
    if (session.status === 'ERROR') return <Alert tone="error">{session.message}</Alert>
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      <Link to={`/editions/${encodeURIComponent(edition.id)}`} className="inline-flex min-h-11 items-center text-sm font-bold text-primary hover:text-primary-hover">Edition details</Link>
      <ParticipantHero title={edition.branding.title ?? edition.name} eyebrow="Join edition" description={registrationStatusMessage(edition)} />
      
      {session.status === 'AUTHENTICATED' && membershipState.status === 'LOADING' && <Panel className="flex min-h-48 items-center justify-center p-8"><LoadingIndicator label="Checking edition membership" /></Panel>}
      {session.status === 'AUTHENTICATED' && membershipState.status === 'ERROR' && <Alert tone="error">Your edition membership could not be checked. No registration action was taken.</Alert>}

      {session.status === 'AUTHENTICATED' && membershipState.status === 'READY' && membershipState.membership && (
        <Panel className="relative overflow-hidden p-4 sm:p-8">
          <div aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5 bg-success" />
          <div className="flex flex-wrap items-center justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Edition membership</p><h2 className="mt-2 text-2xl font-bold text-text-primary">You are registered</h2></div><StatusBadge tone="success">Registered</StatusBadge></div>
          <dl className="mt-6 grid gap-4 border-y border-border py-5 sm:grid-cols-2">
            <div><dt className="text-xs font-semibold uppercase tracking-wide text-text-secondary">Participant</dt><dd className="mt-1 font-semibold text-text-primary">{session.globalUser.fullName}</dd></div>
            <div><dt className="text-xs font-semibold uppercase tracking-wide text-text-secondary">Edition</dt><dd className="mt-1 font-semibold text-text-primary">{edition.name}</dd></div>
            <div><dt className="text-xs font-semibold uppercase tracking-wide text-text-secondary">Tarang ID</dt><dd className="mt-1 font-bold text-text-primary">{membershipState.membership.tarangId}</dd></div>
            <div><dt className="text-xs font-semibold uppercase tracking-wide text-text-secondary">Company</dt><dd className="mt-1 font-semibold text-text-primary">{membershipState.membership.companyNameSnapshot}</dd></div>
          </dl>
          <div className="mt-6 flex flex-wrap gap-3"><Link className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-action px-5 font-bold text-white sm:w-auto" to={`/editions/${edition.id}/events`}>Explore & register for events</Link><Link className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-border px-4 font-bold text-primary sm:w-auto" to={`/participant/editions/${edition.id}/events`}>My Registrations</Link></div>
        </Panel>
      )}

      {session.status === 'AUTHENTICATED' && membershipState.status === 'READY' && !membershipState.membership && registrationOpen && (
        <CompanySelectionEntryState
          key={`${edition.id}:${session.firebaseUser.uid}`}
          editionId={edition.id}
          userId={session.firebaseUser.uid}
          registrationService={registrationService}
          onMembershipRefresh={() => refreshMembership(edition.id, session.firebaseUser.uid)}
        />
      )}

      {!registrationOpen && !(session.status === 'AUTHENTICATED' && membershipState.status === 'READY' && membershipState.membership) && (
        <Panel className="relative overflow-hidden p-4 sm:p-8"><div aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5 bg-accent" /><StatusBadge tone="warning">Registration unavailable</StatusBadge><h2 className="mt-4 text-2xl font-bold text-text-primary">Registration cannot be started now</h2><p className="mt-3 text-sm leading-6 text-text-secondary">This edition is public, but its current lifecycle stage does not permit new participant registration.</p></Panel>
      )}
    </div>
  )
}
