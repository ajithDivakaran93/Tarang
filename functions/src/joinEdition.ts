import {
  FieldValue,
  Timestamp,
  type DocumentData,
  type DocumentSnapshot,
  type Firestore,
} from 'firebase-admin/firestore'
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import {
  hasValidationErrors,
  validateEditionMembership,
  validateFirebaseIdentifier,
  validateTarangIdPolicy,
} from '../../src/features/membership/services/membershipValidation'
import type {
  EditionMembershipContract,
  ParticipantIdentityPolicyContract,
} from '../../src/features/membership/types/membership'
import {
  hasExactFields,
  isRecord,
  parseExistingMembership,
  requireAuthenticatedUid,
  requireEligibleCompany,
  requireEligibleEdition,
  requireEligibleGlobalUser,
  throwSanitizedCallableError,
} from './backendValidation'
import { requireNoActiveCompanyRequest } from './companyRequestState'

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

function requireIdentityPolicy(snapshot: DocumentSnapshot, editionId: string) {
  if (!snapshot.exists) {
    throw new HttpsError('failed-precondition', 'Participant identity policy is not configured.')
  }

  const data = snapshot.data() as DocumentData
  if (
    !hasExactFields(data, [
      'editionId',
      'prefix',
      'sequencePadding',
      'startingSequence',
      'createdAt',
      'updatedAt',
    ])
    || typeof data.editionId !== 'string'
    || typeof data.prefix !== 'string'
    || typeof data.sequencePadding !== 'number'
    || typeof data.startingSequence !== 'number'
  ) {
    throw new HttpsError('failed-precondition', 'Participant identity policy is invalid.')
  }
  const policy: ParticipantIdentityPolicyContract = {
    editionId: data.editionId,
    prefix: data.prefix,
    sequencePadding: data.sequencePadding,
    startingSequence: data.startingSequence,
  }
  const validTimestamps = data.createdAt instanceof Timestamp && data.updatedAt instanceof Timestamp

  if (
    policy.editionId !== editionId
    || hasValidationErrors(validateTarangIdPolicy(policy))
    || !validTimestamps
  ) {
    throw new HttpsError('failed-precondition', 'Participant identity policy is invalid.')
  }

  return policy
}

function nextSequenceFromAllocator(
  snapshot: DocumentSnapshot,
  editionId: string,
  startingSequence: number,
) {
  if (!snapshot.exists) return startingSequence

  const data = snapshot.data() as DocumentData
  if (
    !hasExactFields(data, ['editionId', 'nextSequence', 'updatedAt'])
    || data.editionId !== editionId
    || !Number.isSafeInteger(data.nextSequence)
    || data.nextSequence < 1
    || !(data.updatedAt instanceof Timestamp)
  ) {
    throw new HttpsError('failed-precondition', 'Tarang ID allocator state is invalid.')
  }

  return data.nextSequence as number
}

function formatTarangId(policy: ParticipantIdentityPolicyContract, sequence: number) {
  const maximumSequence = (10 ** policy.sequencePadding) - 1
  if (sequence > maximumSequence) {
    throw new HttpsError('failed-precondition', 'Tarang ID sequence is exhausted for this edition.')
  }
  return `${policy.prefix}-${String(sequence).padStart(policy.sequencePadding, '0')}`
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

        requireEligibleEdition(editionSnapshot, input.editionId)
        const companyNameSnapshot = requireEligibleCompany(companySnapshot, input.companyId)
        const policy = requireIdentityPolicy(policySnapshot, input.editionId)

        if (!allocatorSnapshot.exists) {
          const existingMemberships = await transaction.get(
            database.collection(`editions/${input.editionId}/memberships`).limit(1),
          )
          if (!existingMemberships.empty) {
            throw new HttpsError(
              'failed-precondition',
              'Tarang ID allocator state is missing for an initialized edition.',
            )
          }
        }

        const sequence = nextSequenceFromAllocator(
          allocatorSnapshot,
          input.editionId,
          policy.startingSequence,
        )
        const tarangId = formatTarangId(policy, sequence)
        const membership: EditionMembershipContract = {
          editionId: input.editionId,
          userId: uid,
          tarangId,
          companyId: input.companyId,
          companyNameSnapshot,
        }

        if (hasValidationErrors(validateEditionMembership(membership))) {
          throw new HttpsError('failed-precondition', 'Generated edition membership is invalid.')
        }

        transaction.set(allocatorRef, {
          editionId: input.editionId,
          nextSequence: sequence + 1,
          updatedAt: FieldValue.serverTimestamp(),
        })
        transaction.create(membershipRef, {
          ...membership,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        })

        return membership
      })
    } catch (error) {
      throwSanitizedCallableError(error, 'Unable to join this edition at the moment.')
    }
  }
}
