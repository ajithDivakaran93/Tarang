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
  normalizeRequestedCompanyName,
  validateEditionMembership,
  validateFirebaseIdentifier,
  validateTarangIdPolicy,
} from '../../src/features/membership/services/membershipValidation'
import type {
  EditionMembershipContract,
  ParticipantIdentityPolicyContract,
} from '../../src/features/membership/types/membership'

export interface JoinEditionInput {
  editionId: string
  companyId: string
}

export type JoinEditionResult = EditionMembershipContract

const USER_STATUSES = ['ACTIVE', 'SUSPENDED', 'DEACTIVATED'] as const
const EDITION_STATUSES = [
  'DRAFT',
  'CONFIGURATION',
  'REGISTRATION_OPEN',
  'REGISTRATION_CLOSED',
  'LIVE',
  'RESULT_FINALIZATION',
  'COMPLETED',
  'ARCHIVED',
] as const
const COMPANY_STATUSES = ['ACTIVE', 'INACTIVE'] as const
const E164_PATTERN = /^\+[1-9][0-9]{7,14}$/
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function hasExactFields(data: DocumentData, fields: readonly string[]) {
  const keys = Object.keys(data)
  return keys.length === fields.length && fields.every((field) => field in data)
}

function isHttpUrl(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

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

function requireEligibleGlobalUser(snapshot: DocumentSnapshot, uid: string) {
  if (!snapshot.exists) throw new HttpsError('not-found', 'Global user profile was not found.')

  const data = snapshot.data() as DocumentData
  const validStatus = USER_STATUSES.includes(data.status)
  const validEmail = data.email === null
    || (typeof data.email === 'string' && data.email.length <= 254 && EMAIL_PATTERN.test(data.email))
  const structurallyValid = hasExactFields(data, [
    'uid',
    'mobileE164',
    'mobileVerified',
    'fullName',
    'email',
    'status',
    'profileCompleted',
    'createdAt',
    'updatedAt',
  ])
    && data.uid === uid
    && typeof data.mobileE164 === 'string'
    && E164_PATTERN.test(data.mobileE164)
    && data.mobileVerified === true
    && (data.fullName === null || typeof data.fullName === 'string')
    && validEmail
    && validStatus
    && typeof data.profileCompleted === 'boolean'
    && data.createdAt instanceof Timestamp
    && data.updatedAt instanceof Timestamp

  if (!structurallyValid) {
    throw new HttpsError('failed-precondition', 'Global user profile is not valid for edition joining.')
  }
  if (data.status !== 'ACTIVE') {
    throw new HttpsError('permission-denied', 'This account is not eligible to join an edition.')
  }
  if (
    data.profileCompleted !== true
    || typeof data.fullName !== 'string'
    || data.fullName.trim().length === 0
    || data.fullName.length > 100
  ) {
    throw new HttpsError('failed-precondition', 'Complete the global profile before joining an edition.')
  }
}

function requireEligibleEdition(snapshot: DocumentSnapshot, editionId: string) {
  if (!snapshot.exists) throw new HttpsError('not-found', 'Edition was not found.')

  const data = snapshot.data() as DocumentData
  if (
    data.id !== editionId
    || !EDITION_STATUSES.includes(data.status)
    || typeof data.isPublic !== 'boolean'
  ) {
    throw new HttpsError('failed-precondition', 'Edition configuration is invalid.')
  }
  if (data.status !== 'REGISTRATION_OPEN' || data.isPublic !== true) {
    throw new HttpsError('failed-precondition', 'This edition is not open for public registration.')
  }
}

function requireEligibleCompany(snapshot: DocumentSnapshot, companyId: string) {
  if (!snapshot.exists) throw new HttpsError('not-found', 'Company was not found.')

  const data = snapshot.data() as DocumentData
  const canonicalName = typeof data.name === 'string' ? data.name.trim() : ''
  const structurallyValid = hasExactFields(data, [
    'id',
    'name',
    'normalizedName',
    'shortName',
    'status',
    'website',
    'createdAt',
    'updatedAt',
  ])
    && data.id === companyId
    && canonicalName.length > 0
    && canonicalName === data.name
    && canonicalName.length <= 120
    && data.normalizedName === normalizeRequestedCompanyName(canonicalName)
    && COMPANY_STATUSES.includes(data.status)
    && (data.shortName === null || (typeof data.shortName === 'string' && data.shortName.length <= 40))
    && (data.website === null || (
      typeof data.website === 'string'
      && data.website.length <= 300
      && isHttpUrl(data.website)
    ))
    && data.createdAt instanceof Timestamp
    && data.updatedAt instanceof Timestamp

  if (!structurallyValid) {
    throw new HttpsError('failed-precondition', 'Company record is invalid.')
  }
  if (data.status !== 'ACTIVE') {
    throw new HttpsError('failed-precondition', 'The selected company is not active.')
  }

  return canonicalName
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

function parseExistingMembership(snapshot: DocumentSnapshot, editionId: string, uid: string) {
  if (!snapshot.exists) return null

  const data = snapshot.data() as DocumentData
  if (
    typeof data.editionId !== 'string'
    || typeof data.userId !== 'string'
    || typeof data.tarangId !== 'string'
    || typeof data.companyId !== 'string'
    || typeof data.companyNameSnapshot !== 'string'
  ) {
    throw new HttpsError('failed-precondition', 'Existing edition membership is invalid.')
  }
  const contract: EditionMembershipContract = {
    editionId: data.editionId,
    userId: data.userId,
    tarangId: data.tarangId,
    companyId: data.companyId,
    companyNameSnapshot: data.companyNameSnapshot,
  }
  const fields = [
    'editionId',
    'userId',
    'tarangId',
    'companyId',
    'companyNameSnapshot',
    'createdAt',
    'updatedAt',
  ] as const

  if (
    !hasExactFields(data, fields)
    || contract.editionId !== editionId
    || contract.userId !== uid
    || hasValidationErrors(validateEditionMembership(contract))
    || !(data.createdAt instanceof Timestamp)
    || !(data.updatedAt instanceof Timestamp)
  ) {
    throw new HttpsError('failed-precondition', 'Existing edition membership is invalid.')
  }

  return contract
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
    const uid = request.auth?.uid
    if (!uid) throw new HttpsError('unauthenticated', 'Authentication is required.')

    const uidError = validateFirebaseIdentifier(uid, 'Authenticated user ID')
    if (uidError) throw new HttpsError('unauthenticated', 'Authenticated identity is invalid.')

    const input = parseInput(request.data)
    const userRef = database.doc(`users/${uid}`)
    const editionRef = database.doc(`editions/${input.editionId}`)
    const companyRef = database.doc(`companies/${input.companyId}`)
    const policyRef = database.doc(`editions/${input.editionId}/settings/participantIdentity`)
    const membershipRef = database.doc(`editions/${input.editionId}/memberships/${uid}`)
    const allocatorRef = database.doc(`editions/${input.editionId}/internal/tarangIdAllocator`)

    try {
      return await database.runTransaction(async (transaction) => {
        const [userSnapshot, membershipSnapshot] = await Promise.all([
          transaction.get(userRef),
          transaction.get(membershipRef),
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
      if (error instanceof HttpsError) throw error
      throw new HttpsError('internal', 'Unable to join this edition at the moment.')
    }
  }
}
