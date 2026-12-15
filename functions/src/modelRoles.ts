import { requireTestAccess } from './testEditionAccess'
import { FieldValue, type Firestore, type Transaction, type DocumentReference } from 'firebase-admin/firestore'
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import { hasExactFields, isRecord, requireAuthenticatedUid, requireEligibleEdition, requireEligibleGlobalUser } from './backendValidation'
import { requireMembership, requireRegistrationEvent, stableKey } from './eventRegistrationState'
import { validateFirebaseIdentifier } from '../../src/features/membership/services/membershipValidation'
import type { FestivalEvent } from '../../src/features/events/types/event'

const validId = (value: unknown): value is string => typeof value === 'string' && !validateFirebaseIdentifier(value, 'ID')
function consentRef(database: Firestore, editionId: string, eventId: string, competitorUid: string) {
  return database.doc(`editions/${editionId}/eventModelConsents/${stableKey(eventId, competitorUid)}`)
}
export function modelRequired(event: Pick<FestivalEvent, 'modelRequired'>) { return event.modelRequired === true }

// The model gives consent from their own authenticated account before entry.
// The initial scope is one supporting model for an individual event.
export function createGrantModelConsentHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>) => {
    const uid = requireAuthenticatedUid(request)
    const data = request.data
    if (!isRecord(data) || !hasExactFields(data, ['editionId','eventId','competitorTarangId','decision']) || !validId(data.editionId) || !validId(data.eventId) || typeof data.competitorTarangId !== 'string' || !data.competitorTarangId.trim() || data.competitorTarangId.length > 80 || (data.decision !== 'GRANT' && data.decision !== 'REVOKE')) throw new HttpsError('invalid-argument', 'Invalid model consent request.')
    const { editionId, eventId, decision } = data
    const tarangId = data.competitorTarangId.trim().toUpperCase()
    const editionRef = database.doc(`editions/${editionId}`)
    await database.runTransaction(async (transaction) => {
      const [edition, eventDoc, modelUser, modelDoc, competitors] = await Promise.all([
        transaction.get(editionRef),
        transaction.get(editionRef.collection('events').doc(eventId)),
        transaction.get(database.doc(`users/${uid}`)),
        transaction.get(editionRef.collection('memberships').doc(uid)),
        transaction.get(editionRef.collection('memberships').where('tarangId','==',tarangId).limit(2)),
      ])
      requireEligibleGlobalUser(modelUser, uid)
      const model = requireMembership(modelDoc, editionId, uid)
      if (competitors.size !== 1 || competitors.docs[0].id === uid) throw new HttpsError('failed-precondition', 'Competitor could not be verified.')
      const competitor = requireMembership(competitors.docs[0], editionId, competitors.docs[0].id)
      if (competitor.companyId !== model.companyId) throw new HttpsError('failed-precondition', 'Competitor could not be verified for your company.')
      const ref = consentRef(database, editionId, eventId, competitor.userId)
      const prior = await transaction.get(ref)
      if (decision === 'REVOKE') {
        if (prior.data()?.modelUid !== uid) throw new HttpsError('permission-denied', 'Only the consenting model may revoke this consent.')
        transaction.delete(ref)
        return
      }
      await requireTestAccess(database, editionId, [uid, competitor.userId], transaction)
      requireEligibleEdition(edition, editionId)
      const event = requireRegistrationEvent(eventDoc, editionId, eventId, new Date(), 'INDIVIDUAL')
      if (!modelRequired(event)) throw new HttpsError('failed-precondition', 'This event does not require a model.')
      requireEligibleGlobalUser(await transaction.get(database.doc(`users/${competitor.userId}`)), competitor.userId)
      if (prior.exists && prior.data()?.modelUid !== uid) throw new HttpsError('already-exists', 'Another model has already consented for this entry.')
      transaction.set(ref, { editionId, eventId, competitorUid: competitor.userId, modelUid: uid, modelTarangId: model.tarangId, companyId: model.companyId, updatedAt: FieldValue.serverTimestamp() })
    })
    return { decision }
  }
}

export async function readRequiredModel(database: Firestore, event: FestivalEvent, competitorUid: string, companyId: string, transaction?: Transaction) {
  if (!modelRequired(event)) return null
  const read = (ref: DocumentReference) => transaction ? transaction.get(ref) : ref.get()
  if (event.type !== 'INDIVIDUAL') throw new HttpsError('failed-precondition', 'Model-based events must be individual events.')
  const data = (await read(consentRef(database, event.editionId, event.id, competitorUid))).data()
  if (!data || data.editionId !== event.editionId || data.eventId !== event.id || data.competitorUid !== competitorUid || data.companyId !== companyId || !validId(data.modelUid) || data.modelUid === competitorUid) throw new HttpsError('failed-precondition', 'A supporting model must first consent for this competitor and event.')
  await requireTestAccess(database, event.editionId, [competitorUid, data.modelUid], transaction)
  const [user, membershipDoc] = await Promise.all([read(database.doc(`users/${data.modelUid}`)), read(database.doc(`editions/${event.editionId}/memberships/${data.modelUid}`))])
  requireEligibleGlobalUser(user, data.modelUid)
  const membership = requireMembership(membershipDoc, event.editionId, data.modelUid)
  if (membership.companyId !== companyId || membership.tarangId !== data.modelTarangId) throw new HttpsError('failed-precondition', 'Model eligibility is no longer valid.')
  return { modelUid: membership.userId, modelTarangId: membership.tarangId }
}
export function modelAssignmentRef(database: Firestore, editionId: string, registrationId: string) {
  return database.doc(`editions/${editionId}/eventModelAssignments/${registrationId}`)
}
