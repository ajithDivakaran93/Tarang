import { validateFirebaseIdentifier } from './membershipValidation'
import type { MembershipRepository } from '../repositories/MembershipRepository'

export class MembershipService {
  constructor(private readonly repository: MembershipRepository) {}

  async getOwnMembership(editionId: string, userId: string) {
    if (
      validateFirebaseIdentifier(editionId, 'Edition ID')
      || validateFirebaseIdentifier(userId, 'User ID')
    ) {
      return null
    }
    return this.repository.getOwnMembership(editionId, userId)
  }
}
