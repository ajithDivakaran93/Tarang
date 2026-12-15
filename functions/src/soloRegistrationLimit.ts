import { FieldValue, type Firestore, type Transaction } from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'
import { parseRegistration, stableKey } from './eventRegistrationState'
import type { EventRegistrationContract } from '../../src/features/registrations/types/eventRegistration'

export const SOLO_REGISTRATION_LIMIT = 5
export const SOLO_LIMIT_MESSAGE = 'A participant can register for a maximum of 5 individual events per edition. Cancel an existing individual registration before adding another.'

export function countsTowardSoloLimit(entry: Pick<EventRegistrationContract, 'type' | 'status'>) {
  return entry.type === 'INDIVIDUAL' && (
    entry.status === 'PENDING_MEMBER_CONFIRMATION' ||
    entry.status === 'PENDING_PAYMENT' ||
    entry.status === 'CONFIRMED'
  )
}

export function assertSoloLimit(current: number, additions: number) {
  if (current + additions > SOLO_REGISTRATION_LIMIT) throw new HttpsError('resource-exhausted', SOLO_LIMIT_MESSAGE)
}

/** The lock serializes direct and HR acquisitions. Registration documents are the
 * source of truth, including legacy entries. Call after other reads and before
 * registration writes; no mutable quota counter or backfill is required. */
export async function reserveSoloSlots(database: Firestore, transaction: Transaction, editionId: string, additions: ReadonlyMap<string, number>) {
  const participants = [...additions.entries()].filter(([, count]) => count > 0).sort(([a], [b]) => a.localeCompare(b))
  const locks = participants.map(([uid]) => database.doc(`editions/${editionId}/soloRegistrationLocks/${stableKey(uid)}`))
  for (const lock of locks) await transaction.get(lock)
  const registrations = database.collection(`editions/${editionId}/eventRegistrations`)
  for (const [uid, count] of participants) {
    const snapshot = await transaction.get(registrations.where('participantIds', 'array-contains', uid))
    const active = snapshot.docs.reduce((total, doc) => total + (countsTowardSoloLimit(parseRegistration(doc, editionId).contract) ? 1 : 0), 0)
    assertSoloLimit(active, count)
  }
  for (const [index, lock] of locks.entries()) transaction.set(lock, { editionId, uid: participants[index][0], updatedAt: FieldValue.serverTimestamp() })
}
