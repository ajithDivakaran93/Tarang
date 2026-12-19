import { genderCategory } from '../../src/features/auth/types/gender'
import { FieldValue, type Firestore, type Transaction } from 'firebase-admin/firestore'
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import { hasExactFields, isRecord, requireAdminUid, requireEligibleGlobalUser } from './backendValidation'
import { validateFirebaseIdentifier } from '../../src/features/membership/services/membershipValidation'
import type { FestivalEventInput } from '../../src/features/events/types/event'

export function matchesGenderEligibility(rule: unknown, category: unknown): boolean {
  return rule === undefined || rule === 'OPEN' || (rule === 'MEN' && category === 'MEN') || (rule === 'WOMEN' && category === 'WOMEN')
}

export async function requireGenderEligibility(database: Firestore, event: FestivalEventInput, editionId: string, userIds: string[], transaction?: Transaction) {
  if (event.genderEligibility === undefined || event.genderEligibility === 'OPEN') return
  const ids = [...new Set(userIds)]
  const read = (path: string) => transaction ? transaction.get(database.doc(path)) : database.doc(path).get()
  const matches = await Promise.all(ids.map(async uid => {
    const override = await read(`editions/${editionId}/participantEligibility/${uid}`)
    if (override.exists) {
      const data = override.data()
      return data?.editionId === editionId && data.userId === uid && matchesGenderEligibility(event.genderEligibility, data.category)
    }
    const user = await read(`users/${uid}`)
    return user.data()?.uid === uid && matchesGenderEligibility(event.genderEligibility, genderCategory(user.data()?.gender))
  }))
  if (matches.some(value => !value)) throw new HttpsError('failed-precondition', 'This event requires the matching gender eligibility. Check your profile or contact the festival administrator.')
}

export function createSetParticipantEligibilityHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>) => {
    const adminUid = requireAdminUid(request)
    const data = request.data
    if (!isRecord(data) || !hasExactFields(data, ['editionId', 'userId', 'category']) || typeof data.editionId !== 'string' || typeof data.userId !== 'string' || validateFirebaseIdentifier(data.editionId, 'Edition ID') || validateFirebaseIdentifier(data.userId, 'User ID') || (data.category !== 'MEN' && data.category !== 'WOMEN' && data.category !== 'UNSPECIFIED')) throw new HttpsError('invalid-argument', 'Invalid eligibility configuration.')
    const { editionId, userId, category } = data
    const ref = database.doc(`editions/${editionId}/participantEligibility/${userId}`)
    await database.runTransaction(async (transaction) => {
      const [edition, user] = await Promise.all([transaction.get(database.doc(`editions/${editionId}`)), transaction.get(database.doc(`users/${userId}`))])
      if (!edition.exists || edition.data()?.id !== editionId || !['DRAFT', 'CONFIGURATION', 'REGISTRATION_OPEN'].includes(edition.data()?.status)) throw new HttpsError('failed-precondition', 'Edition is not available for eligibility administration.')
      requireEligibleGlobalUser(user, userId)
      const previous = await transaction.get(ref)
      transaction.set(ref, { editionId, userId, category, verifiedByUid: adminUid, updatedAt: FieldValue.serverTimestamp() })
      transaction.create(database.collection(`editions/${editionId}/participantEligibilityAudit`).doc(), { editionId, userId, previousCategory: previous.data()?.category ?? null, category, actorUid: adminUid, createdAt: FieldValue.serverTimestamp() })
    })
    return { editionId, userId }
  }
}
