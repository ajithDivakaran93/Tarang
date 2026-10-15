import { describe, expect, it, vi } from 'vitest'
import type { MembershipRepository } from '../repositories/MembershipRepository'
import type { EditionMembership } from '../types/membership'
import { MembershipService } from './MembershipService'

const membership: EditionMembership = {
  editionId: 'edition-a',
  userId: 'user-a',
  tarangId: 'TRG-00001',
  companyId: 'company-a',
  companyNameSnapshot: 'Acme Technologies',
  createdAt: new Date(),
  updatedAt: new Date(),
}

describe('MembershipService', () => {
  it('reads only the exact edition/user membership', async () => {
    const getOwnMembership = vi.fn(async () => membership)
    const service = new MembershipService({ getOwnMembership })
    await expect(service.getOwnMembership('edition-a', 'user-a')).resolves.toEqual(membership)
    expect(getOwnMembership).toHaveBeenCalledWith('edition-a', 'user-a')
  })

  it('rejects malformed identifiers before calling the repository', async () => {
    const getOwnMembership = vi.fn<MembershipRepository['getOwnMembership']>()
    const service = new MembershipService({ getOwnMembership })
    await expect(service.getOwnMembership('../edition', 'user-a')).resolves.toBeNull()
    expect(getOwnMembership).not.toHaveBeenCalled()
  })
})
