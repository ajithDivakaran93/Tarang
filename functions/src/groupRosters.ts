import { Timestamp, type Firestore, type Transaction } from 'firebase-admin/firestore'
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import { isRecord, requireAuthenticatedUid, requireEligibleGlobalUser, requireEligibleEdition, hasExactFields, throwSanitizedCallableError } from './backendValidation'
import { requireTestAccess } from './testEditionAccess'
import { parseRegistration, requireMembership, requireRegistrationEvent } from './eventRegistrationState'
import { validateFirebaseIdentifier } from '../../src/features/membership/services/membershipValidation'
import { normalizeGroupRoster, type GroupRoster, type GroupRosterMember } from '../../src/features/registrations/types/groupRoster'
import { parseStoredEvent } from './events'

export function parseRosterMembers(input: unknown): GroupRosterMember[] {
  try { return normalizeGroupRoster(input) }
  catch (error) { throw new HttpsError('invalid-argument', error instanceof Error ? error.message : 'Invalid group members.') }
}
function identifier(value: unknown) {
  if (typeof value !== 'string' || validateFirebaseIdentifier(value, 'Identifier')) throw new HttpsError('invalid-argument', 'Invalid registration identifier.')
  return value
}

export function createGroupRosterHandler(database: Firestore, update: boolean) {
  return async (request: CallableRequest<unknown>): Promise<GroupRoster | null> => {
    const uid = requireAuthenticatedUid(request)
    const data = request.data
    if (!isRecord(data) || !hasExactFields(data, update ? ['editionId','registrationId','members','revision'] : ['editionId','registrationId'])) throw new HttpsError('invalid-argument', 'Invalid roster request.')
    const editionId = identifier(data.editionId); const registrationId = identifier(data.registrationId)
    const proposed = update ? parseRosterMembers(data.members) : null
    try {
      return await database.runTransaction(async (transaction: Transaction) => {
        const ref = database.doc(`editions/${editionId}/groupRosters/${registrationId}`)
        const [user, edition, membership, registration, roster] = await Promise.all([
          transaction.get(database.doc(`users/${uid}`)),
          transaction.get(database.doc(`editions/${editionId}`)),
          transaction.get(database.doc(`editions/${editionId}/memberships/${uid}`)),
          transaction.get(database.doc(`editions/${editionId}/eventRegistrations/${registrationId}`)),
          transaction.get(ref),
        ])
        requireEligibleGlobalUser(user, uid)
        await requireTestAccess(database, editionId, [uid], transaction)
        const entry = parseRegistration(registration, editionId, registrationId).contract
        if (entry.origin !== 'PARTICIPANT' || entry.type !== 'GROUP' || entry.initiatorUserId !== uid) throw new HttpsError('permission-denied', 'Only the group coordinator can manage this roster.')
        if (requireMembership(membership, editionId, uid).companyId !== entry.companyId) throw new HttpsError('permission-denied', 'Company membership has changed.')
        if (!roster.exists) {
          if (update) throw new HttpsError('failed-precondition', 'This is an existing invitation-based registration.')
          return null
        }
        const stored = roster.data()!
        if (stored.editionId !== editionId || stored.registrationId !== registrationId || stored.coordinatorUid !== uid || !Number.isSafeInteger(stored.revision) || stored.revision < 1) throw new HttpsError('failed-precondition', 'Invalid roster state.')
        const eventDoc = await transaction.get(database.doc(`editions/${editionId}/events/${entry.eventId}`))
        const event = parseStoredEvent(eventDoc, editionId, entry.eventId).input
        const maxParticipants = Math.min(50, event.maxParticipants ?? 50)
        const now = Timestamp.now()
        let editable = ['PENDING_PAYMENT','CONFIRMED'].includes(entry.status) && (!entry.expiresAt || entry.expiresAt > now.toDate())
        try { requireEligibleEdition(edition, editionId); requireRegistrationEvent(eventDoc, editionId, entry.eventId, now.toDate(), 'GROUP') } catch { editable = false }
        let members = parseRosterMembers(stored.members)
        let revision = stored.revision as number
        if (proposed !== null) {
          if (!editable) throw new HttpsError('failed-precondition', 'Roster editing is closed.')
          if (data.revision !== revision) throw new HttpsError('aborted', 'Roster changed. Reload before saving.')
          if (proposed.length + 1 > maxParticipants) throw new HttpsError('invalid-argument', 'Too many group members.')
          if (proposed.some(member => member.mobile === String(user.data()?.mobileE164 ?? '').replace(/^\+91/, ''))) throw new HttpsError('invalid-argument', 'Do not add the coordinator again.')
          members = proposed; revision += 1
          transaction.update(ref, { members, revision, updatedAt: now })
        }
        return { members, revision, minParticipants: event.minParticipants, maxParticipants, editable, complete: members.length + 1 >= event.minParticipants }
      })
    } catch (error) { throwSanitizedCallableError(error, 'Unable to access group roster.') }
  }
}
