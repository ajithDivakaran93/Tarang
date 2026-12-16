import { isVisibleRegistration } from '@/features/registrations/services/registrationVisibility'
import type { CompanyBatchItemInput, CompanyPortalSnapshot } from '../types/companyPortal'
import type { FestivalEvent } from '@/features/events/types/event'
import { validateCompanyBatchItems, validateCompanyBatchSubmissionSize } from './companyPortalValidation'

export function scopeCompanyPortal(snapshot: CompanyPortalSnapshot, companyId: string) {
  return {
    associates: snapshot.associates.filter(item => item.companyId === companyId),
    invitations: snapshot.invitations.filter(item => item.companyId === companyId),
    batches: snapshot.batches.filter(item => item.companyId === companyId && isVisibleRegistration(item)),
  }
}
export function appendCompanyEntries(existing: CompanyBatchItemInput[], event: FestivalEvent, selected: string[]) {
  const ids = [...new Set(selected)]
  if (!ids.length) throw new Error('Select at least one verified employee.')
  if (event.type === 'GROUP' && (ids.length < event.minParticipants || (event.maxParticipants !== null && ids.length > event.maxParticipants))) {
    throw new Error('Group size must be at least '+event.minParticipants+(event.maxParticipants===null?'': ' and at most '+event.maxParticipants)+'.')
  }
  const additions = event.type === 'INDIVIDUAL' ? ids.map(id=>({eventId:event.id,participantUserIds:[id]})) : [{eventId:event.id,participantUserIds:ids}]
  const next = [...existing,...additions]
  const error = validateCompanyBatchItems(next) ?? validateCompanyBatchSubmissionSize(next)
  if(error) throw new Error(error)
  const keys = next.flatMap(item=>item.participantUserIds.map(uid=>JSON.stringify([item.eventId,uid])))
  if(new Set(keys).size!==keys.length) throw new Error('An employee is already included for this event in the draft.')
  return next
}
export function summarizeCompanyBatches(batches: CompanyPortalSnapshot['batches'], now: Date) {
  const ready = batches.filter(batch=>batch.status==='READY_FOR_PAYMENT' && batch.expiresAt!==null && new Date(batch.expiresAt)>now)
  return {drafts:batches.filter(b=>b.status==='DRAFT').length,awaitingConsent:batches.filter(b=>b.status==='AWAITING_CONSENT').length,confirmed:batches.filter(b=>b.status==='CONFIRMED').reduce((sum,b)=>sum+b.itemCount,0),readyFees:ready.reduce((sum,b)=>sum+b.totalAmountPaise,0),readyCount:ready.length}
}
