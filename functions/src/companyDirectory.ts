import { isProvisionalParticipant } from './hrClaimIdentity'
import { FieldPath, type Firestore } from 'firebase-admin/firestore'
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import { hasExactFields, isRecord, requireAuthenticatedUid, throwSanitizedCallableError } from './backendValidation'
import { requireCompanyAuthority } from './companyPortal'
import { parseRegistration, requireMembership } from './eventRegistrationState'
import { validateFirebaseIdentifier } from '../../src/features/membership/services/membershipValidation'
import type { CompanyDirectoryPage } from '../../src/features/companyPortal/types/companyPortal'

const PAGE_SIZE = 100
function id(value: unknown): string {
  if (typeof value !== 'string' || validateFirebaseIdentifier(value, 'ID')) throw new HttpsError('invalid-argument', 'Invalid identifier.')
  return value
}

export function listCompanyDirectoryHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>): Promise<CompanyDirectoryPage> => {
    const uid = requireAuthenticatedUid(request)
    if (!isRecord(request.data) || !hasExactFields(request.data, ['editionId', 'companyId', 'kind', 'cursor'])) throw new HttpsError('invalid-argument', 'Invalid directory request.')
    const { kind } = request.data
    if (kind !== 'employees' && kind !== 'registrations') throw new HttpsError('invalid-argument', 'Invalid directory kind.')
    const editionId = id(request.data.editionId); const companyId = id(request.data.companyId)
    const cursor = request.data.cursor === null ? null : id(request.data.cursor)
    try {
      return await database.runTransaction(async transaction => {
        await requireCompanyAuthority(transaction, database, editionId, companyId, uid)
        const base = database.collection(`editions/${editionId}/${kind === 'employees' ? 'memberships' : 'eventRegistrations'}`)
          .where('companyId', '==', companyId).orderBy(FieldPath.documentId())
        const result = await transaction.get((cursor ? base.startAfter(cursor) : base).limit(PAGE_SIZE + 1))
        const docs = result.docs.slice(0, PAGE_SIZE)
        const nextCursor = result.size > PAGE_SIZE ? docs[docs.length - 1].id : null
        if (kind === 'employees') {
          const memberships = docs.map(doc => requireMembership(doc, editionId, doc.id))
          if (memberships.some(item => item.companyId !== companyId)) throw new HttpsError('failed-precondition', 'Invalid company membership.')
          const users = memberships.length ? await transaction.getAll(...memberships.map(item => database.doc(`users/${item.userId}`))) : []
          const names = new Map(users.map(user => [user.id, user.data()?.fullName]))
          return { employees: memberships.map(item => ({
            userId: item.userId, tarangId: item.tarangId,
            fullName: typeof names.get(item.userId) === 'string' ? names.get(item.userId) as string : 'Name unavailable',
          })), registrations: [], nextCursor }
        }
        const registrations = docs.filter(doc => doc.data().status !== 'EXPIRED' && doc.data().paymentStatus !== 'EXPIRED').map(doc => parseRegistration(doc, editionId, doc.id).contract)
        if (registrations.some(item => item.companyId !== companyId)) throw new HttpsError('failed-precondition', 'Invalid company registration.')
        const provisionalIds=[...new Set(registrations.flatMap(item=>item.participantIds.filter(isProvisionalParticipant)))]
        const names=new Map<string,string>()
        for(let i=0;i<provisionalIds.length;i+=100){
          const identities=await transaction.getAll(...provisionalIds.slice(i,i+100).map(uid=>database.doc(`editions/${editionId}/hrParticipantIdentities/${uid}`)))
          for(const identity of identities){const data=identity.data();if(data?.editionId===editionId&&data.companyId===companyId&&typeof data.name==='string')names.set(identity.id,data.name)}
        }
        return { employees: [], registrations: registrations.map(item => ({
          id: item.id, eventId: item.eventId, eventName: item.eventNameSnapshot, type: item.type,
          origin: item.origin, participantTarangIds: item.participantTarangIds, participantNames:item.participantIds.map(uid=>names.get(uid)??''), status: item.status,
          paymentStatus: item.paymentStatus, amountPaise: item.amountPaise,
        })), nextCursor }
      })
    } catch (error) { throwSanitizedCallableError(error, 'Unable to load company directory.') }
  }
}
