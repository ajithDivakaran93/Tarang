import { FieldValue, type Firestore, type Transaction } from 'firebase-admin/firestore'
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import { hasExactFields, isRecord, requireAdminUid } from './backendValidation'
import { validateFirebaseIdentifier } from '../../src/features/membership/services/membershipValidation'
import { companyCounterRef, readCounter } from './eventRegistrationState'

type Quota = { editionId: string; quotaId: string; eventIds: string[]; maximum: number }
const validId = (value: unknown): value is string => typeof value === 'string' && !validateFirebaseIdentifier(value, 'ID')
function parseQuota(value: unknown, editionId: string, quotaId: string): Quota {
  if (!isRecord(value) || value.editionId !== editionId || value.quotaId !== quotaId || !Array.isArray(value.eventIds) || value.eventIds.length < 2 || value.eventIds.length > 20 || !value.eventIds.every(validId) || new Set(value.eventIds).size !== value.eventIds.length || typeof value.maximum !== 'number' || !Number.isSafeInteger(value.maximum) || value.maximum < 1) throw new HttpsError('failed-precondition', 'Shared company quota configuration is invalid.')
  return { editionId, quotaId, eventIds: value.eventIds, maximum: value.maximum }
}
export function checkSharedQuota(held: number, added: number, maximum: number) {
  if (held + added > maximum) throw new HttpsError('resource-exhausted', 'The shared company entry limit has been reached.')
}

// Reuse the existing company counters; no additional holds or expiry accounting.
export async function requireSharedCompanyQuota(database: Firestore, transaction: Transaction, editionId: string, companyId: string, increments: Map<string, number>) {
  const mappings = await Promise.all([...increments.keys()].map(async (eventId) => ({ eventId, snapshot: await transaction.get(database.doc(`editions/${editionId}/eventQuotaMemberships/${eventId}`)) })))
  const quotaIds = new Set<string>()
  for (const { eventId, snapshot } of mappings) {
    if (!snapshot.exists) continue
    const data = snapshot.data()
    if (!data || data.editionId !== editionId || data.eventId !== eventId || !validId(data.quotaId)) throw new HttpsError('failed-precondition', 'Invalid shared quota membership.')
    quotaIds.add(data.quotaId)
  }
  for (const quotaId of quotaIds) {
    const quota = parseQuota((await transaction.get(database.doc(`editions/${editionId}/eventCompanyQuotas/${quotaId}`))).data(), editionId, quotaId)
    const members = await Promise.all(quota.eventIds.map((eventId) => transaction.get(database.doc(`editions/${editionId}/eventQuotaMemberships/${eventId}`))))
    if (members.some((snapshot, index) => snapshot.data()?.quotaId !== quotaId || snapshot.data()?.editionId !== editionId || snapshot.data()?.eventId !== quota.eventIds[index]) || mappings.some(({eventId, snapshot}) => snapshot.data()?.quotaId === quotaId && !quota.eventIds.includes(eventId))) throw new HttpsError('failed-precondition', 'Shared quota membership is inconsistent.')
    const counters = await Promise.all(quota.eventIds.map((eventId) => transaction.get(companyCounterRef(database, editionId, eventId, companyId))))
    const held = counters.reduce((sum, snapshot, index) => sum + readCounter(snapshot, { editionId, eventId: quota.eventIds[index], companyId }).heldEntries, 0)
    const added = quota.eventIds.reduce((sum, eventId) => sum + (increments.get(eventId) ?? 0), 0)
    checkSharedQuota(held, added, quota.maximum)
  }
}

export function createSaveSharedQuotaHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>) => {
    const uid = requireAdminUid(request)
    const data = request.data
    if (!isRecord(data) || !hasExactFields(data, ['editionId', 'quotaId', 'eventIds', 'maximum']) || !validId(data.editionId) || !validId(data.quotaId)) throw new HttpsError('invalid-argument', 'Invalid quota request.')
    const quota = parseQuota(data, data.editionId, data.quotaId)
    const editionRef = database.doc(`editions/${quota.editionId}`)
    const quotaRef = editionRef.collection('eventCompanyQuotas').doc(quota.quotaId)
    await database.runTransaction(async (transaction) => {
      const [edition, existing] = await Promise.all([transaction.get(editionRef), transaction.get(quotaRef)])
      if (!edition.exists || edition.data()?.id !== quota.editionId || !['DRAFT','CONFIGURATION'].includes(edition.data()?.status)) throw new HttpsError('failed-precondition', 'Quotas may be configured only before registration opens.')
      const prior = existing.exists ? parseQuota(existing.data(), quota.editionId, quota.quotaId) : null
      const ids = [...new Set([...quota.eventIds, ...(prior?.eventIds ?? [])])]
      const refs = ids.map((id) => editionRef.collection('eventQuotaMemberships').doc(id))
      const [events, mappings] = await Promise.all([Promise.all(ids.map((id) => transaction.get(editionRef.collection('events').doc(id)))), Promise.all(refs.map((ref) => transaction.get(ref)))])
      if (events.some((snapshot, index) => !snapshot.exists || snapshot.data()?.editionId !== quota.editionId || snapshot.data()?.id !== ids[index])) throw new HttpsError('failed-precondition', 'Every quota event must belong to this edition.')
      if (mappings.some((snapshot, index) => snapshot.exists && (snapshot.data()?.quotaId !== quota.quotaId || snapshot.data()?.editionId !== quota.editionId || snapshot.data()?.eventId !== ids[index]))) throw new HttpsError('already-exists', 'An event already belongs to another quota.')
      for (let i = 0; i < ids.length; i++) {
        if (quota.eventIds.includes(ids[i])) transaction.set(refs[i], { editionId: quota.editionId, eventId: ids[i], quotaId: quota.quotaId })
        else transaction.delete(refs[i])
      }
      transaction.set(quotaRef, { ...quota, updatedByUid: uid, updatedAt: FieldValue.serverTimestamp() })
    })
    return quota
  }
}
export function createListSharedQuotasHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>) => {
    requireAdminUid(request)
    const data = request.data
    if (!isRecord(data) || !hasExactFields(data, ['editionId']) || !validId(data.editionId)) throw new HttpsError('invalid-argument', 'Edition required.')
    const snapshot = await database.collection(`editions/${data.editionId}/eventCompanyQuotas`).get()
    return { quotas: snapshot.docs.map((doc) => parseQuota(doc.data(), data.editionId as string, doc.id)) }
  }
}
