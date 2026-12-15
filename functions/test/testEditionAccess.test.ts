import { describe, expect, it } from 'vitest'
import { isValidTesterGrant } from '../src/testEditionAccess'
describe('test edition grants', () => {
  it('requires active grant matching edition and uid', () => {
    const grant = { active: true, editionId: 'test-a', uid: 'user-a' }
    expect(isValidTesterGrant(grant, 'test-a', 'user-a')).toBe(true)
    expect(isValidTesterGrant(grant, 'test-b', 'user-a')).toBe(false)
    expect(isValidTesterGrant(grant, 'test-a', 'user-b')).toBe(false)
    expect(isValidTesterGrant({ ...grant, active: false }, 'test-a', 'user-a')).toBe(false)
    expect(isValidTesterGrant(undefined, 'test-a', 'user-a')).toBe(false)
  })
})
