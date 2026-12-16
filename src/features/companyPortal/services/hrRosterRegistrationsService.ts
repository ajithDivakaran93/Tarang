import { httpsCallable } from 'firebase/functions'
import { functions } from '@/lib/firebase/client'
export interface HrRosterItem{eventId:string;employeeIds:string[]}
export function submitHrRosterBatch(editionId:string,companyId:string,items:HrRosterItem[],idempotencyKey:string,expectedAmountPaise:number){
  return httpsCallable<{editionId:string;companyId:string;items:HrRosterItem[];idempotencyKey:string;expectedAmountPaise:number;attested:boolean},{batchId:string;status:string;totalAmountPaise:number}>(functions,'submitHrRosterBatch')({editionId,companyId,items,idempotencyKey,expectedAmountPaise,attested:true}).then(result=>result.data)
}
