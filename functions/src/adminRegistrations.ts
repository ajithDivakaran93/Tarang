import { isProvisionalParticipant } from './hrClaimIdentity'
import { FieldPath, type Firestore } from 'firebase-admin/firestore'
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import { requireAdminUid, requireEligibleGlobalUser, isRecord, hasExactFields, throwSanitizedCallableError } from './backendValidation'
import { parseRegistration } from './eventRegistrationState'
import { parseRosterMembers } from './groupRosters'
import { parseStoredEvent } from './events'
import { validateFirebaseIdentifier } from '../../src/features/membership/services/membershipValidation'

function id(value: unknown) {
  if (typeof value !== 'string' || validateFirebaseIdentifier(value, 'Identifier')) throw new HttpsError('invalid-argument', 'Invalid identifier.')
  return value
}
async function authorize(database: Firestore, request: CallableRequest<unknown>, fields: string[]) {
  const uid = requireAdminUid(request)
  if (!isRecord(request.data) || !hasExactFields(request.data, fields)) throw new HttpsError('invalid-argument', 'Invalid request.')
  requireEligibleGlobalUser(await database.doc(`users/${uid}`).get(), uid)
  const editionId = id(request.data.editionId)
  const edition = await database.doc(`editions/${editionId}`).get()
  if (!edition.exists || edition.data()?.id !== editionId) throw new HttpsError('not-found', 'Edition not found.')
  return { editionId, data: request.data }
}

export function createAdminRegistrationListHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>) => {
    const { editionId, data } = await authorize(database, request, ['editionId','cursor'])
    const cursor = data.cursor === null ? null : id(data.cursor)
    try {
      const collection = database.collection(`editions/${editionId}/eventRegistrations`)
      const base = collection.orderBy(FieldPath.documentId())
      const snapshot = await (cursor ? base.startAfter(cursor) : base).limit(101).get()
      const docs = snapshot.docs.slice(0,100)
      const registrations = docs.filter(doc => doc.data().status !== 'EXPIRED' && doc.data().paymentStatus !== 'EXPIRED').map(doc => parseRegistration(doc,editionId,doc.id))
      const uids = [...new Set(registrations.flatMap(r=>[r.contract.initiatorUserId,...r.contract.participantIds]))]
      const names = new Map<string,string>()
      for(let i=0;i<uids.length;i+=100) {
        const users = await database.getAll(...uids.slice(i,i+100).map(uid=>database.doc(isProvisionalParticipant(uid)?`editions/${editionId}/hrParticipantIdentities/${uid}`:`users/${uid}`)))
        users.forEach(user=>{const name=isProvisionalParticipant(user.id)?user.data()?.name:user.data()?.fullName;if(typeof name==='string')names.set(user.id,name)})
      }
      return { rows: registrations.map(({contract:r,createdAt})=>({
        id:r.id, editionId, eventId:r.eventId,eventName:r.eventNameSnapshot,companyId:r.companyId,companyName:r.companyNameSnapshot,
        type:r.type,origin:r.origin,status:r.status,paymentStatus:r.paymentStatus,paymentResponsibility:r.paymentResponsibility.type,
        coordinatorName:names.get(r.initiatorUserId)??'Name unavailable',
        participants:r.participantIds.map((uid,index)=>({name:names.get(uid)??'Name unavailable',tarangId:r.participantTarangIds[index]??''})),
        amountPaise:r.amountPaise,createdAt:createdAt.toDate().toISOString(),expiresAt:r.expiresAt?.toISOString()??null,
      })),nextCursor:snapshot.size>100?docs[docs.length-1].id:null }
    } catch(error){throwSanitizedCallableError(error,'Unable to list registrations.')}
  }
}

export function createAdminRegistrationRosterHandler(database: Firestore) {
  return async(request: CallableRequest<unknown>)=>{
    const {editionId,data}=await authorize(database,request,['editionId','registrationId'])
    const registrationId=id(data.registrationId)
    try {
      const [registration,roster]=await Promise.all([
        database.doc(`editions/${editionId}/eventRegistrations/${registrationId}`).get(),
        database.doc(`editions/${editionId}/groupRosters/${registrationId}`).get(),
      ])
      const entry=parseRegistration(registration,editionId,registrationId).contract
      if(entry.status==='EXPIRED'||entry.paymentStatus==='EXPIRED'||entry.type!=='GROUP'||!roster.exists)return null
      const stored=roster.data()!
      if(stored.editionId!==editionId||stored.registrationId!==registrationId||stored.coordinatorUid!==entry.initiatorUserId)throw new HttpsError('failed-precondition','Invalid roster state.')
      const members=parseRosterMembers(stored.members)
      const event=parseStoredEvent(await database.doc(`editions/${editionId}/events/${entry.eventId}`).get(),editionId,entry.eventId).input
      return {members,minimum:event.minParticipants,maximum:event.maxParticipants,complete:members.length+1>=event.minParticipants&&(event.maxParticipants===null||members.length+1<=event.maxParticipants),revision:stored.revision}
    } catch(error){throwSanitizedCallableError(error,'Unable to load group roster.')}
  }
}
