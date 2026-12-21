import { FieldValue, type Firestore, type Transaction } from 'firebase-admin/firestore'
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import { requireAdminUid, requireAuthenticatedUid, requireEligibleGlobalUser, isRecord, hasExactFields } from './backendValidation'
import { validateFirebaseIdentifier } from '../../src/features/membership/services/membershipValidation'

const validId = (value: unknown): value is string => typeof value === 'string' && !validateFirebaseIdentifier(value, 'ID')

export function isValidTesterGrant(data: unknown, editionId: string, uid: string) {
  return isRecord(data) && data.active === true && data.uid === uid && data.editionId === editionId
}

export async function requireTestAccess(database: Firestore, editionId: string, userIds: string[], transaction?: Transaction) {
  const ref = database.doc(`editions/${editionId}`)
  const edition = await (transaction ? transaction.get(ref) : ref.get())
  if (!edition.exists) throw new HttpsError('not-found', 'Edition unavailable.')
  if (edition.data()?.isTest !== true) return
  const ids = [...new Set(userIds)]
  if (!ids.length || ids.some((id) => !validId(id))) throw new HttpsError('permission-denied', 'Tester authorization required.')
  const grants = await Promise.all(ids.map((id) => {
    const grant = ref.collection('testAccess').doc(id)
    return transaction ? transaction.get(grant) : grant.get()
  }))
  if (grants.some((grant, index) => !isValidTesterGrant(grant.data(), editionId, ids[index]))) throw new HttpsError('permission-denied', 'Tester authorization required.')
}

export function createManageTestAccessHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>) => {
    const actor = requireAdminUid(request)
    const data = request.data
    if (!isRecord(data) || !validId(data.editionId) || typeof data.active !== 'boolean' || !(hasExactFields(data, ['editionId','uid','active']) && validId(data.uid) || hasExactFields(data, ['editionId','mobile','active']) && typeof data.mobile === 'string' && /^\+[1-9][0-9]{7,14}$/.test(data.mobile))) throw new HttpsError('invalid-argument', 'Edition, tester mobile or UID and access decision required.')
    const { editionId, active } = data
    const ref = database.doc(`editions/${editionId}`)
    const uid = await database.runTransaction(async transaction => {
      let uid = data.uid
      if (typeof data.mobile === 'string') {
        const matches = await transaction.get(database.collection('users').where('mobileE164', '==', data.mobile).limit(2))
        if (matches.size !== 1 || matches.docs[0].data().mobileVerified !== true || matches.docs[0].data().uid !== matches.docs[0].id) throw new HttpsError('failed-precondition', 'A unique verified account is required.')
        uid = matches.docs[0].id
      }
      if (!validId(uid)) throw new HttpsError('invalid-argument', 'Tester identifier is invalid.')
      const [edition, user] = await Promise.all([transaction.get(ref), transaction.get(database.doc(`users/${uid}`))])
      if (!edition.exists || edition.data()?.isTest !== true || edition.data()?.isPublic !== false) throw new HttpsError('failed-precondition', 'Only private test editions support tester grants.')
      if (active && (!user.exists || user.data()?.uid !== uid || user.data()?.mobileVerified !== true || user.data()?.status !== 'ACTIVE')) throw new HttpsError('failed-precondition', 'Tester must have an active verified account.')
      transaction.set(ref.collection('testAccess').doc(uid), { editionId, uid, active, updatedByUid: actor, updatedAt: FieldValue.serverTimestamp() })
      return uid
    })
    return { editionId, uid, active }
  }
}

/** Return only IDs of private test editions with a currently valid grant for the caller.
 * Existing grants are discovered without migration or a collection-group index.
 */
export function createListMyTestEditionsHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>) => {
    const uid = requireAuthenticatedUid(request)
    if (!isRecord(request.data) || !hasExactFields(request.data, [])) throw new HttpsError('invalid-argument', 'No arguments are required.')
    requireEligibleGlobalUser(await database.doc(`users/${uid}`).get(), uid)
    const editions = await database.collection('editions').where('isTest', '==', true).get()
    const privateEditions = editions.docs.filter(edition => edition.data().isPublic === false && edition.data().id === edition.id)
    const editionIds: string[] = []
    // Bound concurrent reads; no private metadata is returned without a valid grant.
    for (let offset = 0; offset < privateEditions.length; offset += 20) {
      const batch = privateEditions.slice(offset, offset + 20)
      const grants = await Promise.all(batch.map(edition => edition.ref.collection('testAccess').doc(uid).get()))
      batch.forEach((edition, index) => {
        if (isValidTesterGrant(grants[index].data(), edition.id, uid)) editionIds.push(edition.id)
      })
    }
    return { editionIds }
  }
}
