import type { CompanyBatchItemInput } from '../types/companyPortal'

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{32,256}$/
const IDEMPOTENCY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{15,127}$/

export function validateInvitationToken(value: string) {
  return TOKEN_PATTERN.test(value) ? null : 'Invitation link is invalid.'
}

export function validateCompanyBatchItems(items: CompanyBatchItemInput[]) {
  if (items.length === 0) return 'Add at least one event entry.'
  if (items.length > 25) return 'A batch may contain at most 25 entries.'
  for (const item of items) {
    if (!item.eventId.trim()) return 'Every batch item requires an event.'
    if (item.participantUserIds.length === 0) return 'Every batch item requires at least one associate.'
    if (new Set(item.participantUserIds).size !== item.participantUserIds.length) return 'An associate may appear only once in an entry.'
  }
  return null
}

export function validateCompanyBatchSubmissionSize(items: CompanyBatchItemInput[]) {
  if (items.length > 10) return 'A submitted batch may contain at most 10 entries.'
  const participantSlots = items.reduce((sum, item) => sum + item.participantUserIds.length, 0)
  if (participantSlots > 100) return 'A submitted batch may contain at most 100 participant slots.'
  return null
}

export function validateCompanyBatchIdempotencyKey(value: string) {
  return IDEMPOTENCY_PATTERN.test(value) ? null : 'Request key must contain 16–128 safe characters.'
}
