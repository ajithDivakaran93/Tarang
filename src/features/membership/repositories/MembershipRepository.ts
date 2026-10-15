import type { EditionMembership } from '../types/membership'

export interface MembershipRepository {
  getOwnMembership(editionId: string, userId: string): Promise<EditionMembership | null>
}
