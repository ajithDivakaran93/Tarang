import { describe, expect, it } from 'vitest'
import { checkSharedQuota } from '../src/sharedCompanyQuota'
describe('shared company quota', () => {
  it('permits exactly the shared maximum', () => expect(() => checkSharedQuota(2, 1, 3)).not.toThrow())
  it('rejects a single entry or batch crossing the shared maximum', () => {
    expect(() => checkSharedQuota(3, 1, 3)).toThrow()
    expect(() => checkSharedQuota(1, 3, 3)).toThrow()
  })
})
