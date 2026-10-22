import { describe, expect, it } from 'vitest'
import { validateCompanyBatchIdempotencyKey, validateCompanyBatchItems, validateCompanyBatchSubmissionSize, validateInvitationToken } from './companyPortalValidation'

describe('company portal validation', () => {
  it('validates invitation tokens without accepting raw short secrets', () => {
    expect(validateInvitationToken('a'.repeat(43))).toBeNull()
    expect(validateInvitationToken('short')).toBeTruthy()
  })

  it('bounds batch size and rejects duplicate participants', () => {
    expect(validateCompanyBatchItems([])).toBeTruthy()
    expect(validateCompanyBatchItems([{ eventId: 'event-a', participantUserIds: ['u1', 'u1'] }])).toBeTruthy()
    expect(validateCompanyBatchItems([{ eventId: 'event-a', participantUserIds: ['u1'] }])).toBeNull()
  })

  it('requires strong idempotency keys', () => {
    expect(validateCompanyBatchIdempotencyKey('company-batch-request-001')).toBeNull()
    expect(validateCompanyBatchIdempotencyKey('short')).toBeTruthy()
  })

  it('bounds atomic company batch submission size', () => {
    expect(validateCompanyBatchSubmissionSize(Array.from({ length: 11 }, (_, index) => ({ eventId: `event-${index}`, participantUserIds: ['user-a'] })))).toMatch(/10 entries/)
    expect(validateCompanyBatchSubmissionSize([{ eventId: 'event-a', participantUserIds: Array.from({ length: 101 }, (_, index) => `user-${index}`) }])).toMatch(/100 participant slots/)
    expect(validateCompanyBatchSubmissionSize([{ eventId: 'event-a', participantUserIds: ['user-a', 'user-b'] }])).toBeNull()
  })
})
