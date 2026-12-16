import { isVisibleRegistration } from '@/features/registrations/services/registrationVisibility'
import { httpsCallable } from 'firebase/functions'
import { functions } from '@/lib/firebase'
import type { EventRegistrationStatus, EventRegistrationType, RegistrationPaymentStatus, EventRegistrationOrigin } from '@/features/registrations/types/eventRegistration'
import type { GroupRosterMember } from '@/features/registrations/types/groupRoster'
export interface AdminRegistrationRow {
  id:string;editionId:string;eventId:string;eventName:string;companyId:string;companyName:string
  type:EventRegistrationType;origin:EventRegistrationOrigin;status:EventRegistrationStatus;paymentStatus:RegistrationPaymentStatus
  paymentResponsibility:'PARTICIPANT'|'COMPANY';coordinatorName:string;participants:{name:string;tarangId:string}[]
  amountPaise:number;createdAt:string;expiresAt:string|null
}
export interface AdminRoster { members:GroupRosterMember[];minimum:number;maximum:number|null;complete:boolean;revision:number }
export async function loadAdminRegistrations(editionId:string, isCurrent:()=>boolean=()=>true){
  const call=httpsCallable<{editionId:string;cursor:string|null},{rows:AdminRegistrationRow[];nextCursor:string|null}>(functions,'listAdminRegistrations')
  const rows:AdminRegistrationRow[]=[]
  let cursor:string|null=null
  do {
    if(!isCurrent())return []
    const page:{rows:AdminRegistrationRow[];nextCursor:string|null}=(await call({editionId,cursor})).data
    if(page.rows.some(row=>row.editionId!==editionId))throw new Error('Unexpected edition.')
    rows.push(...page.rows.filter(isVisibleRegistration))
    if(page.nextCursor && page.nextCursor===cursor)throw new Error('Invalid pagination.')
    cursor=page.nextCursor
  }while(cursor)
  return rows
}
export async function loadAdminRoster(editionId:string,registrationId:string){
  return (await httpsCallable<{editionId:string;registrationId:string},AdminRoster|null>(functions,'getAdminRegistrationRoster')({editionId,registrationId})).data
}
