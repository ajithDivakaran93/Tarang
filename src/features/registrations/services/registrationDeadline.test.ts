import { describe, expect, it } from 'vitest'
import { formatRegistrationDeadline } from './registrationDeadline'

describe('registration deadline presentation', () => {
  it('renders a fixed IST date and 12-hour time independent of browser timezone', () => {
    expect(formatRegistrationDeadline(new Date('2026-12-23T04:36:00Z'))).toBe('23 Dec 2026, 10:06 AM IST')
  })
  it('does not invent a missing deadline', () => {
    expect(formatRegistrationDeadline(null)).toBe('Deadline unavailable')
  })
})
