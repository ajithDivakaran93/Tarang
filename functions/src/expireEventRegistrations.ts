import { Timestamp, type Firestore } from 'firebase-admin/firestore'
import {
  companyCounterRef,
  eventCounterRef,
  parseRegistration,
  participantCounterRef,
} from './eventRegistrationState'
import { releaseRegistration } from './eventRegistrations'

const EXPIRY_BATCH_SIZE = 100

/**
 * Releases bounded batches of expired participant-held reservations. Re-running is
 * safe because the transaction re-checks the current status and expiry before it writes.
 */
export function createExpireEventRegistrationsHandler(database: Firestore) {
  return async () => {
    const now = Timestamp.now()
    const due = await database.collectionGroup('eventRegistrations')
      .where('expiresAt', '<=', now)
      .limit(EXPIRY_BATCH_SIZE)
      .get()
    let expired = 0
    for (const candidate of due.docs) {
      const changed = await database.runTransaction(async (transaction) => {
        const current = await transaction.get(candidate.ref)
        const editionId = candidate.ref.parent.parent?.id
        if (!editionId || !current.exists) return false
        const parsed = parseRegistration(current, editionId, current.id)
        const registration = parsed.contract
        // Company-origin entries are expired as one atomic batch so counters and
        // the consolidated checkout state cannot diverge.
        if (registration.origin === 'COMPANY') return false
        if (!['PENDING_MEMBER_CONFIRMATION', 'PENDING_PAYMENT'].includes(registration.status)
          || !registration.expiresAt || registration.expiresAt > now.toDate()) return false
        const participantRefs = registration.confirmedParticipantIds.map((uid) => participantCounterRef(database, editionId, registration.eventId, uid))
        const aggregateRef = eventCounterRef(database, editionId, registration.eventId)
        const companyRef = companyCounterRef(database, editionId, registration.eventId, registration.companyId)
        const [aggregate, company, ...participants] = await Promise.all([
          transaction.get(aggregateRef), transaction.get(companyRef), ...participantRefs.map((ref) => transaction.get(ref)),
        ])
        await releaseRegistration(database, transaction, registration, participants, aggregate, company, now)
        transaction.update(candidate.ref, {
          status: 'EXPIRED',
          paymentStatus: registration.paymentStatus === 'PENDING' ? 'EXPIRED' : registration.paymentStatus,
          expiresAt: null,
          updatedAt: now,
        })
        return true
      })
      if (changed) expired += 1
    }
    return { inspected: due.size, expired }
  }
}
