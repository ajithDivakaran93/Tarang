import { isVisibleRegistration } from '@/features/registrations/services/registrationVisibility'
import type { AdminRegistrationRow } from './adminRegistrationService'

export interface RegistrationFilters { search:string;company:string;event:string;type:string;status:string;payment:string }
export const emptyFilters:RegistrationFilters={search:'',company:'',event:'',type:'',status:'',payment:''}
export function filterRegistrations(rows:AdminRegistrationRow[],filter:RegistrationFilters){
  const term=filter.search.trim().toLocaleLowerCase()
  return rows.filter(isVisibleRegistration).filter(r=>(!filter.company||r.companyId===filter.company)&&(!filter.event||r.eventId===filter.event)&&(!filter.type||r.type===filter.type)&&(!filter.status||r.status===filter.status)&&(!filter.payment||r.paymentStatus===filter.payment)&&(!term||[r.eventName,r.companyName,r.coordinatorName,...r.participants.flatMap(p=>[p.name,p.tarangId])].some(value=>value.toLocaleLowerCase().includes(term))))
}
export function registrationStats(rows:AdminRegistrationRow[]){
  const visible=rows.filter(isVisibleRegistration)
  const active=visible.filter(r=>['PENDING_PAYMENT','CONFIRMED','PENDING_MEMBER_CONFIRMATION'].includes(r.status))
  return {total:visible.length,active:active.length,solo:active.filter(r=>r.type==='INDIVIDUAL').length,group:active.filter(r=>r.type==='GROUP').length,confirmed:active.filter(r=>r.status==='CONFIRMED').length,pending:active.filter(r=>r.status==='PENDING_PAYMENT').length}
}
// Prevent spreadsheet formula injection in untrusted text fields.
export function csvCell(value:unknown){
  let text=String(value??'')
  if(/^[\s]*[=+\-@]|^[\t\r\n]/.test(text))text="'"+text
  return '"'+text.replace(/"/g,'""')+'"'
}
export function registrationCsv(rows:AdminRegistrationRow[]){
  const columns=['Registration ID','Edition ID','Event','Company','Type','Origin','Coordinator','Account participant names','Tarang IDs','Registration status','Payment status','Payment responsibility','Fee INR','Created UTC','Expiry UTC']
  return [columns,...rows.filter(isVisibleRegistration).map(r=>[r.id,r.editionId,r.eventName,r.companyName,r.type,r.origin,r.coordinatorName,r.participants.map(p=>p.name).join('; '),r.participants.map(p=>p.tarangId).join('; '),r.status,r.paymentStatus,r.paymentResponsibility,(r.amountPaise/100).toFixed(2),r.createdAt,r.expiresAt??''])].map(row=>row.map(csvCell).join(',')).join('\r\n')
}
