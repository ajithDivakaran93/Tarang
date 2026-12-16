import { httpsCallable } from 'firebase/functions'
import { functions } from '@/lib/firebase/client'
export async function claimMyHrRegistrations(){
  return (await httpsCallable<Record<string,never>,{claimed:number;needsReview:number}>(functions,'claimMyHrRegistrations')({})).data
}
