import { requireTestAccess } from './testEditionAccess'
import { Timestamp, type Firestore } from 'firebase-admin/firestore'
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import { validateFirebaseIdentifier } from '../../src/features/membership/services/membershipValidation'
import type { EventRegistrationContract } from '../../src/features/registrations/types/eventRegistration'
import { isRecord, requireAuthenticatedUid, requireEligibleGlobalUser, throwSanitizedCallableError } from './backendValidation'
import { parseRegistration, requireMembership, stableKey } from './eventRegistrationState'

export const MAX_CHECKOUT_ENTRIES = 50

function identifier(value: unknown, label: string): string {
  if (typeof value !== 'string') throw new HttpsError('invalid-argument', label + ' is required.')
  const error = validateFirebaseIdentifier(value, label)
  if (error) throw new HttpsError('invalid-argument', error)
  return value
}

export function parseParticipantCheckoutInput(data: unknown) {
  if (!isRecord(data) || Object.keys(data).length !== 2 || !('editionId' in data) || !('registrationIds' in data)) {
    throw new HttpsError('invalid-argument', 'Provide only the edition and selected registration IDs.')
  }
  const editionId = identifier(data.editionId, 'Edition ID')
  if (!Array.isArray(data.registrationIds) || data.registrationIds.length < 1 || data.registrationIds.length > MAX_CHECKOUT_ENTRIES) {
    throw new HttpsError('invalid-argument', 'Select between one and 50 registrations.')
  }
  const registrationIds = data.registrationIds.map((id) => identifier(id, 'Registration ID'))
  if (new Set(registrationIds).size !== registrationIds.length) throw new HttpsError('invalid-argument', 'Duplicate registrations are not allowed.')
  return { editionId, registrationIds: registrationIds.sort() }
}

/** Read-only checkout preparation, never an order or proof of payment. */
export function buildParticipantCheckoutQuote(entries: readonly EventRegistrationContract[], editionId: string, uid: string, now: Date) {
  if (entries.length < 1 || entries.length > MAX_CHECKOUT_ENTRIES || new Set(entries.map((entry) => entry.id)).size !== entries.length) {
    throw new HttpsError('invalid-argument', 'Invalid checkout selection.')
  }
  let amountPaise = 0
  let expiresAt = Number.POSITIVE_INFINITY
  const items = entries.map((entry) => {
    if (entry.editionId !== editionId || entry.origin !== 'PARTICIPANT' || entry.paymentResponsibility.type !== 'PARTICIPANT'
      || entry.paymentResponsibility.userId !== uid || entry.initiatorUserId !== uid || !entry.participantIds.includes(uid)) {
      throw new HttpsError('permission-denied', 'A selected registration is not payable by this account.')
    }
    if (entry.status !== 'PENDING_PAYMENT' || entry.paymentStatus !== 'PENDING' || entry.paymentOrderId !== null
      || entry.currency !== 'INR' || !Number.isSafeInteger(entry.amountPaise) || entry.amountPaise <= 0
      || entry.pendingParticipantIds.length !== 0 || !entry.expiresAt || !Number.isFinite(entry.expiresAt.getTime())
      || entry.expiresAt.getTime() <= now.getTime()) {
      throw new HttpsError('failed-precondition', 'A selected registration is not available for checkout.')
    }
    amountPaise += entry.amountPaise
    if (!Number.isSafeInteger(amountPaise)) throw new HttpsError('failed-precondition', 'Checkout amount is invalid.')
    expiresAt = Math.min(expiresAt, entry.expiresAt.getTime())
    return { registrationId: entry.id, eventId: entry.eventId, eventName: entry.eventNameSnapshot, amountPaise: entry.amountPaise }
  }).sort((a, b) => a.registrationId.localeCompare(b.registrationId))
  const deadline = new Date(expiresAt).toISOString()
  return {
    editionId, items, amountPaise, currency: 'INR' as const, expiresAt: deadline,
    quoteId: stableKey('participant-checkout-quote-v1', editionId, uid, JSON.stringify(items), deadline),
    paymentOrderId: null, paymentEnabled: false as const,
  }
}

export function prepareParticipantCheckoutHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>) => {
    const uid = requireAuthenticatedUid(request)
    const input = parseParticipantCheckoutInput(request.data)
    try {
      return await database.runTransaction(async (transaction) => {
        const [user, membership, ...snapshots] = await Promise.all([
          transaction.get(database.doc(`users/${uid}`)),
          transaction.get(database.doc(`editions/${input.editionId}/memberships/${uid}`)),
          ...input.registrationIds.map((id) => transaction.get(database.doc(`editions/${input.editionId}/eventRegistrations/${id}`))),
        ])
        await requireTestAccess(database, input.editionId, [uid], transaction)
        requireEligibleGlobalUser(user, uid)
        requireMembership(membership, input.editionId, uid)
        const entries = snapshots.map((snapshot, index) => parseRegistration(snapshot, input.editionId, input.registrationIds[index]).contract)
        return buildParticipantCheckoutQuote(entries, input.editionId, uid, Timestamp.now().toDate())
      })
    } catch (error) { throwSanitizedCallableError(error, 'Unable to prepare participant checkout.') }
  }
}
