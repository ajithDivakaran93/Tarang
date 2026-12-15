import { FieldValue, type Firestore, type DocumentSnapshot } from 'firebase-admin/firestore'
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import { validateFirebaseIdentifier, validateTarangIdPolicy, hasValidationErrors } from '../../src/features/membership/services/membershipValidation'
import type { ParticipantIdentityPolicyContract } from '../../src/features/membership/types/membership'
import { isRecord, hasExactFields, requireAdminUid, throwSanitizedCallableError } from './backendValidation'
import { requireIdentityPolicy } from './participantIdentity'

export function parseIdentityConfiguration(data: unknown): ParticipantIdentityPolicyContract {
  if (!isRecord(data) || !hasExactFields(data, ['editionId', 'prefix', 'sequencePadding', 'startingSequence'])
    || typeof data.editionId !== 'string' || typeof data.prefix !== 'string'
    || typeof data.sequencePadding !== 'number' || typeof data.startingSequence !== 'number') {
    throw new HttpsError('invalid-argument', 'Invalid Tarang ID configuration.')
  }
  const policy = { editionId: data.editionId, prefix: data.prefix, sequencePadding: data.sequencePadding, startingSequence: data.startingSequence }
  const errors = validateTarangIdPolicy(policy)
  if (hasValidationErrors(errors)) throw new HttpsError('invalid-argument', Object.values(errors).join(' '))
  return policy
}

export function identityConfigurationLocked(status: unknown, allocatorExists: boolean, hasMemberships: boolean) {
  return allocatorExists || hasMemberships || (status !== 'DRAFT' && status !== 'CONFIGURATION')
}

function editionStatus(snapshot: DocumentSnapshot, editionId: string) {
  if (!snapshot.exists) throw new HttpsError('not-found', 'Edition not found.')
  const data = snapshot.data()
  if (data?.id !== editionId) throw new HttpsError('failed-precondition', 'Invalid edition.')
  return data.status
}

export function getParticipantIdentityConfigurationHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>) => {
    requireAdminUid(request)
    const data = request.data
    if (!isRecord(data) || !hasExactFields(data, ['editionId']) || typeof data.editionId !== 'string' || validateFirebaseIdentifier(data.editionId, 'Edition ID')) {
      throw new HttpsError('invalid-argument', 'Edition ID is required.')
    }
    const editionId = data.editionId
    const edition = database.doc(`editions/${editionId}`)
    try {
      return await database.runTransaction(async (transaction) => {
        const [editionDoc, policyDoc, allocator, members] = await Promise.all([
          transaction.get(edition),
          transaction.get(edition.collection('settings').doc('participantIdentity')),
          transaction.get(edition.collection('internal').doc('tarangIdAllocator')),
          transaction.get(edition.collection('memberships').limit(1)),
        ])
        const locked = identityConfigurationLocked(editionStatus(editionDoc, editionId), allocator.exists, !members.empty)
        return { policy: policyDoc.exists ? requireIdentityPolicy(policyDoc, editionId) : null, locked }
      })
    } catch (error) { throwSanitizedCallableError(error, 'Unable to load Tarang ID configuration.') }
  }
}

export function saveParticipantIdentityConfigurationHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>) => {
    requireAdminUid(request)
    const policy = parseIdentityConfiguration(request.data)
    const edition = database.doc(`editions/${policy.editionId}`)
    const policyRef = edition.collection('settings').doc('participantIdentity')
    try {
      return await database.runTransaction(async (transaction) => {
        const [editionDoc, policyDoc, allocator, members] = await Promise.all([
          transaction.get(edition), transaction.get(policyRef),
          transaction.get(edition.collection('internal').doc('tarangIdAllocator')),
          transaction.get(edition.collection('memberships').limit(1)),
        ])
        if (identityConfigurationLocked(editionStatus(editionDoc, policy.editionId), allocator.exists, !members.empty)) {
          throw new HttpsError('failed-precondition', 'Tarang ID configuration is locked once registration opens or IDs are allocated.')
        }
        if (policyDoc.exists) requireIdentityPolicy(policyDoc, policy.editionId)
        transaction.set(policyRef, { ...policy, createdAt: policyDoc.exists ? policyDoc.get('createdAt') : FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() })
        return { policy, locked: false }
      })
    } catch (error) { throwSanitizedCallableError(error, 'Unable to save Tarang ID configuration.') }
  }
}
