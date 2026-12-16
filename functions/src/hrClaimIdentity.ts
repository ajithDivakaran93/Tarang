import { type Firestore, type Transaction } from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'
import { stableKey } from './eventRegistrationState'

export const HR_PROVISIONAL_PREFIX='hr:'
export const mobileClaimKey=(mobileE164:string)=>stableKey('hr-mobile',mobileE164)
export const mobileClaimRef=(database:Firestore,editionId:string,mobileE164:string)=>database.doc(`hrMobileClaims/${mobileClaimKey(mobileE164)}/editions/${editionId}`)
export function isProvisionalParticipant(key:string){return key.startsWith(HR_PROVISIONAL_PREFIX)}

/** Serialized with HR acquisition via the same per-mobile claim document.
 * Existing flows must not acquire entries against an unmapped account. */
export async function requireMappedHrIdentity(database:Firestore,transaction:Transaction,editionId:string,uids:string[]){
  for(const uid of new Set(uids)){
    if(isProvisionalParticipant(uid))throw new HttpsError('permission-denied','An authenticated participant is required.')
    const user=await transaction.get(database.doc(`users/${uid}`))
    const mobile=user.data()?.mobileE164
    if(typeof mobile!=='string')continue
    const claim=await transaction.get(mobileClaimRef(database,editionId,mobile))
    if(claim.exists && claim.data()?.claimedUid!==uid)throw new HttpsError('failed-precondition','Your HR registrations must be linked first. Open your participant dashboard and refresh.')
  }
}
