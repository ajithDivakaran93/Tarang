import { requireMappedHrIdentity } from './hrClaimIdentity'
import { requireTestAccess } from './testEditionAccess'
import {
  type Firestore,
} from 'firebase-admin/firestore'
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import { validateFirebaseIdentifier } from '../../src/features/membership/services/membershipValidation'
import type { EditionMembershipContract } from '../../src/features/membership/types/membership'
import {
  isRecord,
  parseExistingMembership,
  requireAuthenticatedUid,
  requireEligibleCompany,
  requireEligibleEdition,
  requireEligibleGlobalUser,
  throwSanitizedCallableError,
} from './backendValidation'
import { requireNoActiveCompanyRequest } from './companyRequestState'
import {
  createMembershipAllocationPlan,
  requireSafeAllocatorInitialization,
  writeMembershipAllocation,
} from './participantIdentity'

export interface JoinEditionInput {
  editionId: string
  companyId: string
}

export type JoinEditionResult = EditionMembershipContract

function invalidArgument(message: string): never {
  throw new HttpsError('invalid-argument', message)
}

function parseInput(data: unknown): JoinEditionInput {
  if (!isRecord(data)) invalidArgument('Request data must contain editionId and companyId.')

  const keys = Object.keys(data)
  if (keys.length !== 2 || !keys.includes('editionId') || !keys.includes('companyId')) {
    invalidArgument('Request data must contain only editionId and companyId.')
  }
  if (typeof data.editionId !== 'string') invalidArgument('Edition ID is required.')
  if (typeof data.companyId !== 'string') invalidArgument('Company ID is required.')

  const editionIdError = validateFirebaseIdentifier(data.editionId, 'Edition ID')
  if (editionIdError) invalidArgument(editionIdError)
  const companyIdError = validateFirebaseIdentifier(data.companyId, 'Company ID')
  if (companyIdError) invalidArgument(companyIdError)

  return { editionId: data.editionId, companyId: data.companyId }
}

export function createJoinEditionHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>): Promise<JoinEditionResult> => {
    const uid = requireAuthenticatedUid(request)
    const input = parseInput(request.data)
    try {
      const userRef = database.doc(`users/${uid}`)
      const editionRef = database.doc(`editions/${input.editionId}`)
      const companyRef = database.doc(`companies/${input.companyId}`)
      const policyRef = database.doc(`editions/${input.editionId}/settings/participantIdentity`)
      const membershipRef = database.doc(`editions/${input.editionId}/memberships/${uid}`)
      const allocatorRef = database.doc(`editions/${input.editionId}/internal/tarangIdAllocator`)
      const companyRequestReservationRef = database.doc(
        `editions/${input.editionId}/companyRequestReservations/${uid}`,
      )
      const pendingCompanyRequestQuery = database
        .collection(`editions/${input.editionId}/companyRequests`)
        .where('userId', '==', uid)
        .where('status', '==', 'PENDING')
        .limit(2)

      return await database.runTransaction(async (transaction) => {
        const [
          userSnapshot,
          membershipSnapshot,
          companyRequestReservationSnapshot,
          pendingCompanyRequestSnapshot,
        ] = await Promise.all([
          transaction.get(userRef),
          transaction.get(membershipRef),
          transaction.get(companyRequestReservationRef),
          transaction.get(pendingCompanyRequestQuery),
        ])

        requireEligibleGlobalUser(userSnapshot, uid)
        await requireMappedHrIdentity(database,transaction,input.editionId,[uid])
        const existingMembership = parseExistingMembership(membershipSnapshot, input.editionId, uid)
        if (existingMembership) {
          if (existingMembership.companyId !== input.companyId) {
            throw new HttpsError(
              'already-exists',
              'Edition membership already exists for a different company and cannot be changed.',
            )
          }
          return existingMembership
        }

        requireNoActiveCompanyRequest(
          companyRequestReservationSnapshot,
          pendingCompanyRequestSnapshot,
          input.editionId,
          uid,
        )

        const [editionSnapshot, companySnapshot, policySnapshot, allocatorSnapshot] = await Promise.all([
          transaction.get(editionRef),
          transaction.get(companyRef),
          transaction.get(policyRef),
          transaction.get(allocatorRef),
        ])

        await requireTestAccess(database, input.editionId, [uid], transaction)
        requireEligibleEdition(editionSnapshot, input.editionId)
        const companyNameSnapshot = requireEligibleCompany(companySnapshot, input.companyId)
        const allocation = createMembershipAllocationPlan({
          editionId: input.editionId,
          userId: uid,
          companyId: input.companyId,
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
        writeMembershipAllocation(transaction, allocatorRef, membershipRef, allocation)

        return allocation.membership
      })
    } catch (error) {
      throwSanitizedCallableError(error, 'Unable to join this edition at the moment.')
    }
  }
}
