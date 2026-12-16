import {
  FieldValue,
  Timestamp,
  type DocumentData,
  type DocumentReference,
  type DocumentSnapshot,
  type QuerySnapshot,
  type Transaction,
} from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'
import {
  hasValidationErrors,
  validateEditionMembership,
  validateTarangIdPolicy,
} from '../../src/features/membership/services/membershipValidation'
import type {
  EditionMembershipContract,
  ParticipantIdentityPolicyContract,
} from '../../src/features/membership/types/membership'
import { hasExactFields } from './backendValidation'

export interface MembershipAllocationPlan {
  membership: EditionMembershipContract
  nextSequence: number
  allocatorExists: boolean
}

export function requireIdentityPolicy(snapshot: DocumentSnapshot, editionId: string) {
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
  if (
    policy.editionId !== editionId
    || hasValidationErrors(validateTarangIdPolicy(policy))
    || !(data.createdAt instanceof Timestamp)
    || !(data.updatedAt instanceof Timestamp)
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

export function formatTarangId(policy: ParticipantIdentityPolicyContract, sequence: number) {
  const maximumSequence = (10 ** policy.sequencePadding) - 1
  if (sequence > maximumSequence) {
    throw new HttpsError('failed-precondition', 'Tarang ID sequence is exhausted for this edition.')
  }
  return `${policy.prefix}-${String(sequence).padStart(policy.sequencePadding, '0')}`
}

export function createMembershipAllocationPlan(input: {
  editionId: string
  userId: string
  companyId: string
  companyNameSnapshot: string
  policySnapshot: DocumentSnapshot
  allocatorSnapshot: DocumentSnapshot
}): MembershipAllocationPlan {
  const policy = requireIdentityPolicy(input.policySnapshot, input.editionId)
  const sequence = nextSequenceFromAllocator(
    input.allocatorSnapshot,
    input.editionId,
    policy.startingSequence,
  )
  const membership: EditionMembershipContract = {
    editionId: input.editionId,
    userId: input.userId,
    tarangId: formatTarangId(policy, sequence),
    companyId: input.companyId,
    companyNameSnapshot: input.companyNameSnapshot,
  }
  if (hasValidationErrors(validateEditionMembership(membership))) {
    throw new HttpsError('failed-precondition', 'Generated edition membership is invalid.')
  }

  return {
    membership,
    nextSequence: sequence + 1,
    allocatorExists: input.allocatorSnapshot.exists,
  }
}

export function requireSafeAllocatorInitialization(
  plan: MembershipAllocationPlan,
  existingMemberships: QuerySnapshot | null,
) {
  if (plan.allocatorExists) return
  if (!existingMemberships || !existingMemberships.empty) {
    throw new HttpsError(
      'failed-precondition',
      'Tarang ID allocator state is missing for an initialized edition.',
    )
  }
}

export function writeMembershipAllocation(
  transaction: Transaction,
  allocatorRef: DocumentReference,
  membershipRef: DocumentReference,
  plan: MembershipAllocationPlan,
) {
  transaction.set(allocatorRef, {
    editionId: plan.membership.editionId,
    nextSequence: plan.nextSequence,
    updatedAt: FieldValue.serverTimestamp(),
  })
  transaction.create(membershipRef, {
    ...plan.membership,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  })
}
