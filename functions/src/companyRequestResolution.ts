import { requireMappedHrIdentity } from './hrClaimIdentity'
import {
  FieldValue,
  type DocumentReference,
  type Firestore,
} from 'firebase-admin/firestore'
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import { validateFirebaseIdentifier } from '../../src/features/membership/services/membershipValidation'
import type {
  CompanyRequestResolutionDecision,
} from '../../src/features/membership/types/membership'
import {
  isRecord,
  parseCanonicalCompany,
  parseExistingMembership,
  requireAdminUid,
  requireEligibleEdition,
  requireEligibleGlobalUser,
  throwSanitizedCallableError,
} from './backendValidation'
import {
  companyNameMatchesQuery,
  companyNameReservationRef,
  type CanonicalCompanyInput,
  type CompanyNameReservationRecord,
  newCompanyDocument,
  parseCanonicalCompanyInput,
  requireCompanyNameAvailable,
  requireCompanyNameOwnedBy,
  writeCompanyNameReservation,
} from './companyMaster'
import {
  parseCompanyRequest,
  parsePendingCompanyRequests,
  parsePendingReservation,
  resolveActivePendingRequest,
} from './companyRequestState'
import {
  createMembershipAllocationPlan,
  requireSafeAllocatorInitialization,
  writeMembershipAllocation,
} from './participantIdentity'

const ADMIN_DECISIONS = ['APPROVE_EXISTING', 'APPROVE_NEW', 'REJECT'] as const
type AdminDecision = (typeof ADMIN_DECISIONS)[number]

export interface ResolveCompanyRequestInput {
  editionId: string
  requestId: string
  decision: AdminDecision
  companyId?: string
}

export interface ResolveCompanyRequestResult {
  editionId: string
  requestId: string
  status: 'APPROVED' | 'REJECTED'
  decision: AdminDecision
  resolvedCompanyId: string | null
  tarangId: string | null
}

function invalidArgument(message: string): never {
  throw new HttpsError('invalid-argument', message)
}

function parseInput(data: unknown): ResolveCompanyRequestInput {
  if (!isRecord(data)) invalidArgument('Resolution details are required.')
  const required = ['editionId', 'requestId', 'decision']
  const allowed = data.decision === 'APPROVE_EXISTING'
    ? [...required, 'companyId']
    : required
  const keys = Object.keys(data)
  if (keys.length !== allowed.length || !allowed.every((field) => field in data)) {
    invalidArgument('Resolution data contains missing or unexpected fields.')
  }
  if (typeof data.editionId !== 'string') invalidArgument('Edition ID is required.')
  if (typeof data.requestId !== 'string') invalidArgument('Company request ID is required.')
  const editionError = validateFirebaseIdentifier(data.editionId, 'Edition ID')
  const requestError = validateFirebaseIdentifier(data.requestId, 'Company request ID')
  if (editionError) invalidArgument(editionError)
  if (requestError) invalidArgument(requestError)
  if (typeof data.decision !== 'string' || !ADMIN_DECISIONS.includes(data.decision as AdminDecision)) {
    invalidArgument('Resolution decision is invalid.')
  }

  if (data.decision === 'APPROVE_EXISTING') {
    if (typeof data.companyId !== 'string') invalidArgument('Company ID is required for approval.')
    const companyError = validateFirebaseIdentifier(data.companyId, 'Company ID')
    if (companyError) invalidArgument(companyError)
    return {
      editionId: data.editionId,
      requestId: data.requestId,
      decision: data.decision,
      companyId: data.companyId,
    }
  }
  return {
    editionId: data.editionId,
    requestId: data.requestId,
    decision: data.decision as Exclude<AdminDecision, 'APPROVE_EXISTING'>,
  }
}

function result(input: {
  editionId: string
  requestId: string
  status: 'APPROVED' | 'REJECTED'
  decision: AdminDecision
  resolvedCompanyId: string | null
  tarangId?: string | null
}): ResolveCompanyRequestResult {
  return { ...input, tarangId: input.tarangId ?? null }
}

function requireMatchingHistoricalDecision(
  input: ResolveCompanyRequestInput,
  status: 'APPROVED' | 'REJECTED',
  storedDecision: CompanyRequestResolutionDecision | null,
  resolvedCompanyId: string | null,
) {
  if (status === 'REJECTED') {
    if (input.decision !== 'REJECT' || storedDecision !== 'REJECT') {
      throw new HttpsError('already-exists', 'Company request already has another resolution.')
    }
    return
  }
  if (
    storedDecision !== input.decision
    || (input.decision === 'APPROVE_EXISTING' && input.companyId !== resolvedCompanyId)
  ) {
    throw new HttpsError('already-exists', 'Company request already has another resolution.')
  }
}

export function createResolveCompanyRequestHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>): Promise<ResolveCompanyRequestResult> => {
    const adminUid = requireAdminUid(request)
    const input = parseInput(request.data)
    const requestRef = database.doc(
      `editions/${input.editionId}/companyRequests/${input.requestId}`,
    )
    const newCompanyRef = database.collection('companies').doc()

    try {
      return await database.runTransaction(async (transaction) => {
        const requestSnapshot = await transaction.get(requestRef)
        const companyRequest = parseCompanyRequest(requestSnapshot, input.editionId)
        const participantUid = companyRequest.userId
        const reservationRef = database.doc(
          `editions/${input.editionId}/companyRequestReservations/${participantUid}`,
        )

        if (companyRequest.status === 'WITHDRAWN') {
          throw new HttpsError('failed-precondition', 'Withdrawn company requests cannot be resolved.')
        }

        if (companyRequest.status === 'APPROVED' || companyRequest.status === 'REJECTED') {
          requireMatchingHistoricalDecision(
            input,
            companyRequest.status,
            companyRequest.resolutionDecision,
            companyRequest.resolvedCompanyId,
          )
          const reservationSnapshot = await transaction.get(reservationRef)
          const reservation = parsePendingReservation(
            reservationSnapshot,
            input.editionId,
            participantUid,
          )
          if (reservation?.requestId === input.requestId) {
            throw new HttpsError('failed-precondition', 'Resolved request still owns a pending reservation.')
          }

          if (companyRequest.status === 'REJECTED') {
            return result({
              editionId: input.editionId,
              requestId: input.requestId,
              status: 'REJECTED',
              decision: 'REJECT',
              resolvedCompanyId: null,
            })
          }

          if (!companyRequest.resolvedCompanyId) {
            throw new HttpsError('failed-precondition', 'Approved request history is invalid.')
          }
          const membershipRef = database.doc(
            `editions/${input.editionId}/memberships/${participantUid}`,
          )
          const companyRef = database.doc(`companies/${companyRequest.resolvedCompanyId}`)
          const [membershipSnapshot, companySnapshot] = await Promise.all([
            transaction.get(membershipRef),
            transaction.get(companyRef),
          ])
          const membership = parseExistingMembership(
            membershipSnapshot,
            input.editionId,
            participantUid,
          )
          const company = parseCanonicalCompany(companySnapshot, companyRequest.resolvedCompanyId)
          if (!membership || membership.companyId !== company.id) {
            throw new HttpsError('failed-precondition', 'Approved request history is inconsistent.')
          }
          return result({
            editionId: input.editionId,
            requestId: input.requestId,
            status: 'APPROVED',
            decision: companyRequest.resolutionDecision as AdminDecision,
            resolvedCompanyId: company.id,
            tarangId: membership.tarangId,
          })
        }

        const pendingQuery = database.collection(`editions/${input.editionId}/companyRequests`)
          .where('userId', '==', participantUid)
          .where('status', '==', 'PENDING')
          .limit(2)
        const [reservationSnapshot, pendingSnapshot] = await Promise.all([
          transaction.get(reservationRef),
          transaction.get(pendingQuery),
        ])
        const reservation = parsePendingReservation(
          reservationSnapshot,
          input.editionId,
          participantUid,
        )
        const pendingRequests = parsePendingCompanyRequests(
          pendingSnapshot,
          input.editionId,
          participantUid,
        )
        const activeRequest = resolveActivePendingRequest(reservation, pendingRequests)
        if (!activeRequest || activeRequest.requestId !== input.requestId) {
          throw new HttpsError('failed-precondition', 'Pending company request state is inconsistent.')
        }

        if (input.decision === 'REJECT') {
          transaction.update(requestRef, {
            status: 'REJECTED',
            resolutionDecision: 'REJECT',
            resolvedCompanyId: null,
            updatedAt: FieldValue.serverTimestamp(),
            resolvedAt: FieldValue.serverTimestamp(),
            resolvedByUid: adminUid,
          })
          transaction.delete(reservationRef)
          return result({
            editionId: input.editionId,
            requestId: input.requestId,
            status: 'REJECTED',
            decision: 'REJECT',
            resolvedCompanyId: null,
          })
        }

        const userRef = database.doc(`users/${participantUid}`)
        const editionRef = database.doc(`editions/${input.editionId}`)
        const membershipRef = database.doc(
          `editions/${input.editionId}/memberships/${participantUid}`,
        )
        const policyRef = database.doc(
          `editions/${input.editionId}/settings/participantIdentity`,
        )
        const allocatorRef = database.doc(
          `editions/${input.editionId}/internal/tarangIdAllocator`,
        )
        const companyRef = input.decision === 'APPROVE_EXISTING'
          ? database.doc(`companies/${input.companyId as string}`)
          : newCompanyRef

        const [
          userSnapshot,
          editionSnapshot,
          membershipSnapshot,
          policySnapshot,
          allocatorSnapshot,
        ] = await Promise.all([
          transaction.get(userRef),
          transaction.get(editionRef),
          transaction.get(membershipRef),
          transaction.get(policyRef),
          transaction.get(allocatorRef),
        ])
        const selectedCompanySnapshot = input.decision === 'APPROVE_EXISTING'
          ? await transaction.get(companyRef)
          : null
        requireEligibleGlobalUser(userSnapshot, participantUid)
        await requireMappedHrIdentity(database,transaction,input.editionId,[participantUid])
        requireEligibleEdition(editionSnapshot, input.editionId)
        if (parseExistingMembership(membershipSnapshot, input.editionId, participantUid)) {
          throw new HttpsError('failed-precondition', 'Edition membership already exists.')
        }

        let companyId: string
        let companyNameSnapshot: string
        let companyNormalizedName: string
        let companyReservationRef: DocumentReference
        let companyReservation: CompanyNameReservationRecord | null = null
        let newCompanyInput: CanonicalCompanyInput | null = null
        let createCompany = false

        if (input.decision === 'APPROVE_EXISTING') {
          const selectedCompany = parseCanonicalCompany(
            selectedCompanySnapshot!,
            input.companyId as string,
          )
          if (selectedCompany.status !== 'ACTIVE') {
            throw new HttpsError('failed-precondition', 'The selected company is not active.')
          }
          companyId = selectedCompany.id
          companyNameSnapshot = selectedCompany.name
          companyNormalizedName = selectedCompany.normalizedName
          companyReservationRef = companyNameReservationRef(
            database,
            selectedCompany.normalizedName,
          )
          const companyMatchesQuery = companyNameMatchesQuery(database, selectedCompany.normalizedName)
          const [companyReservationSnapshot, companyMatchesSnapshot] = await Promise.all([
            transaction.get(companyReservationRef),
            transaction.get(companyMatchesQuery),
          ])
          companyReservation = requireCompanyNameOwnedBy(
            companyReservationSnapshot,
            companyMatchesSnapshot,
            selectedCompany.normalizedName,
            selectedCompany.id,
          )
        } else {
          const requestedCompany = parseCanonicalCompanyInput({
            name: companyRequest.requestedName,
            shortName: '',
            website: '',
          })
          if (requestedCompany.normalizedName !== companyRequest.normalizedRequestedName) {
            throw new HttpsError('failed-precondition', 'Requested company name is inconsistent.')
          }
          companyId = newCompanyRef.id
          companyNameSnapshot = requestedCompany.name
          companyNormalizedName = requestedCompany.normalizedName
          companyReservationRef = companyNameReservationRef(
            database,
            requestedCompany.normalizedName,
          )
          const companyMatchesQuery = companyNameMatchesQuery(database, requestedCompany.normalizedName)
          const [companyReservationSnapshot, companyMatchesSnapshot] = await Promise.all([
            transaction.get(companyReservationRef),
            transaction.get(companyMatchesQuery),
          ])
          requireCompanyNameAvailable(
            companyReservationSnapshot,
            companyMatchesSnapshot,
            requestedCompany.normalizedName,
          )
          newCompanyInput = requestedCompany
          createCompany = true
        }

        const allocation = createMembershipAllocationPlan({
          editionId: input.editionId,
          userId: participantUid,
          companyId,
          companyNameSnapshot,
          policySnapshot,
          allocatorSnapshot,
        })
        const existingMemberships = allocation.allocatorExists
          ? null
          : await transaction.get(
            database.collection(`editions/${input.editionId}/memberships`).limit(1),
          )
        requireSafeAllocatorInitialization(allocation, existingMemberships)

        if (createCompany) {
          transaction.create(companyRef, newCompanyDocument(companyId, newCompanyInput!))
        }
        writeCompanyNameReservation(
          transaction,
          companyReservationRef,
          companyNormalizedName,
          companyId,
          companyReservation,
        )
        writeMembershipAllocation(transaction, allocatorRef, membershipRef, allocation)
        transaction.update(requestRef, {
          status: 'APPROVED',
          resolutionDecision: input.decision,
          resolvedCompanyId: companyId,
          updatedAt: FieldValue.serverTimestamp(),
          resolvedAt: FieldValue.serverTimestamp(),
          resolvedByUid: adminUid,
        })
        transaction.delete(reservationRef)

        return result({
          editionId: input.editionId,
          requestId: input.requestId,
          status: 'APPROVED',
          decision: input.decision,
          resolvedCompanyId: companyId,
          tarangId: allocation.membership.tarangId,
        })
      })
    } catch (error) {
      throwSanitizedCallableError(error, 'Unable to resolve the company request at the moment.')
    }
  }
}
