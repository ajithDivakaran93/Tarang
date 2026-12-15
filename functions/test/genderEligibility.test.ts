import { describe, expect, it } from 'vitest'
import { matchesGenderEligibility } from '../src/genderEligibility'

describe('gender eligibility', () => {
  it('allows open and legacy events without a category record', () => {
    expect(matchesGenderEligibility(undefined, undefined)).toBe(true)
    expect(matchesGenderEligibility('OPEN', undefined)).toBe(true)
  })
  it('requires matching organizer-confirmed category for restricted events', () => {
    expect(matchesGenderEligibility('MEN', 'MEN')).toBe(true)
    expect(matchesGenderEligibility('WOMEN', 'WOMEN')).toBe(true)
    for (const category of [undefined, null, 'UNSPECIFIED', 'WOMEN']) expect(matchesGenderEligibility('MEN', category)).toBe(false)
    expect(matchesGenderEligibility('WOMEN', 'MEN')).toBe(false)
    expect(matchesGenderEligibility('INVALID', 'MEN')).toBe(false)
  })
})
