import { describe, expect, it } from 'vitest'
import { canCancelEventRegistration, validateIdempotencyKey, validateMemberTarangIds } from './registrationValidation'

describe('registration validation', () => {
  it('validates idempotency request keys', () => {
    expect(validateIdempotencyKey('request-1234567890')).toBeNull()
    expect(validateIdempotencyKey('short')).toBeTruthy()
    expect(validateIdempotencyKey('request/unsafe/value')).toBeTruthy()
  })

  it('validates unique Tarang identifiers', () => {
    expect(validateMemberTarangIds(['TRG26-00001', 'TRG26-00002'])).toBeNull()
    expect(validateMemberTarangIds(['TRG26-00001', 'TRG26-00001'])).toMatch(/only once/i)
    expect(validateMemberTarangIds(['bad value'])).toMatch(/valid Tarang IDs/i)
  })

  it('limits cancellation to pending states', () => {
    expect(canCancelEventRegistration('PENDING_PAYMENT')).toBe(true)
    expect(canCancelEventRegistration('PENDING_MEMBER_CONFIRMATION')).toBe(true)
    expect(canCancelEventRegistration('CONFIRMED')).toBe(false)
    expect(canCancelEventRegistration('EXPIRED')).toBe(false)
  })
})
