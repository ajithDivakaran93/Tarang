import { FieldValue, type Firestore, type Transaction } from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'
import type { EventRegistrationContract } from '../../src/features/registrations/types/eventRegistration'
import { parseRegistration, stableKey } from './eventRegistrationState'

export const MAX_SOLO_ENTRIES = 5

/**
 * Read authoritative active entries inside the same transaction as creation.
 * A shared per-user lock document serializes competing individual and company submissions.
 * Terminal entries are excluded, so release requires no separate counter migration.
 */
export async function enforceSoloRegistrationLimit(
  database: Firestore,
  transaction: Transaction,
  editionId: string,
  proposed: readonly Pick<EventRegistrationContract, 'type' | 'participantIds'>[],
) {
  const additions = new Map<string, number>()
  for (const entry of proposed) {
    if (entry.type !== 'INDIVIDUAL') continue
    for (const uid of entry.participantIds) additions.set(uid, (additions.get(uid) ?? 0) + 1)
  }
  const locks = await Promise.all([...additions].map(async ([uid, count]) => {
    const lock = database.doc(`editions/${editionId}/soloRegistrationLocks/${stableKey(uid)}`)
    await transaction.get(lock)
    const active = await transaction.get(database.collection(`editions/${editionId}/eventRegistrations`)
      .where('participantIds', 'array-contains', uid)
      .where('type', '==', 'INDIVIDUAL')
      .where('status', 'in', ['PENDING_MEMBER_CONFIRMATION', 'PENDING_PAYMENT', 'CONFIRMED'])
      .limit(MAX_SOLO_ENTRIES))
    for (const snapshot of active.docs) parseRegistration(snapshot, editionId)
    if (active.size + count > MAX_SOLO_ENTRIES) {
      throw new HttpsError('resource-exhausted', 'A participant can register for a maximum of five solo events per edition.')
    }
    return { lock, uid }
  }))
  // All reads precede writes; callers must invoke this after their final read.
  for (const { lock, uid } of locks) {
    transaction.set(lock, { editionId, userId: uid, updatedAt: FieldValue.serverTimestamp() })
  }
}
