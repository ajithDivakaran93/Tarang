import { describe, expect, it } from 'vitest'
import type { Firestore } from 'firebase-admin/firestore'
import type { FestivalEventInput } from '../../src/features/events/types/event'
import { matchesGenderEligibility, requireGenderEligibility } from '../src/genderEligibility'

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

describe('profile eligibility fallback', () => {
  function database(records: Record<string, Record<string, unknown>>) {
    return {doc:(path:string)=>({get:async()=>({exists:path in records,data:()=>records[path]})})} as unknown as Firestore
  }
  const women={genderEligibility:'WOMEN'} as FestivalEventInput
  it('accepts matching self-declared gender without an admin record', async () => {
    await expect(requireGenderEligibility(database({'users/a':{uid:'a',gender:'FEMALE'}}),women,'edition',['a'])).resolves.toBeUndefined()
    await expect(requireGenderEligibility(database({'users/a':{uid:'a',gender:'MALE'}}),women,'edition',['a'])).rejects.toThrow('matching gender')
  })
  it('prioritizes an administrative override and does not allow unspecified restricted eligibility', async () => {
    await expect(requireGenderEligibility(database({'users/a':{uid:'a',gender:'FEMALE'},'editions/edition/participantEligibility/a':{editionId:'edition',userId:'a',category:'UNSPECIFIED'}}),women,'edition',['a'])).rejects.toThrow('matching gender')
  })
})
