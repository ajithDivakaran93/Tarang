import { describe, expect, it } from 'vitest'
import { identityConfigurationLocked, parseIdentityConfiguration } from '../src/adminParticipantIdentity'

const policy = { editionId: 'edition-a', prefix: 'TRG27', sequencePadding: 5, startingSequence: 1 }

describe('admin participant identity configuration', () => {
  it('accepts a valid edition-specific policy', () => {
    expect(parseIdentityConfiguration(policy)).toEqual(policy)
  })
  it('rejects invalid formats and unexpected fields', () => {
    for (const invalid of [
      { ...policy, prefix: 'trg27' }, { ...policy, prefix: 'A-B' },
      { ...policy, sequencePadding: 0 }, { ...policy, sequencePadding: 13 },
      { ...policy, startingSequence: 0 }, { ...policy, startingSequence: 100000 },
      { ...policy, startingSequence: 1.5 }, { ...policy, editionId: 'a/b' },
      { ...policy, startingSequence: '1' }, { ...policy, admin: true },
    ]) expect(() => parseIdentityConfiguration(invalid)).toThrow()
  })
  it('permits configuration only before registration and allocation', () => {
    expect(identityConfigurationLocked('DRAFT', false, false)).toBe(false)
    expect(identityConfigurationLocked('CONFIGURATION', false, false)).toBe(false)
    expect(identityConfigurationLocked('CONFIGURATION', true, false)).toBe(true)
    expect(identityConfigurationLocked('CONFIGURATION', false, true)).toBe(true)
    for (const status of ['REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'LIVE', 'RESULT_FINALIZATION', 'COMPLETED', 'ARCHIVED', undefined]) {
      expect(identityConfigurationLocked(status, false, false)).toBe(true)
    }
  })
})
