import { doc, getDoc, Timestamp, type DocumentData } from 'firebase/firestore'
import { firestore } from '@/lib/firebase'
import { hasValidationErrors, validateEditionMembership } from '../services/membershipValidation'
import type { MembershipRepository } from './MembershipRepository'
import type { EditionMembership, EditionMembershipContract } from '../types/membership'

function mapMembership(data: DocumentData): EditionMembership {
  const fields = [
    'editionId',
    'userId',
    'tarangId',
    'companyId',
    'companyNameSnapshot',
    'createdAt',
    'updatedAt',
  ]
  if (
    Object.keys(data).length !== fields.length
    || !fields.every((field) => field in data)
    || typeof data.editionId !== 'string'
    || typeof data.userId !== 'string'
    || typeof data.tarangId !== 'string'
    || typeof data.companyId !== 'string'
    || typeof data.companyNameSnapshot !== 'string'
  ) {
    throw new Error('Edition membership data is invalid.')
  }
  const contract: EditionMembershipContract = {
    editionId: data.editionId,
    userId: data.userId,
    tarangId: data.tarangId,
    companyId: data.companyId,
    companyNameSnapshot: data.companyNameSnapshot,
  }
  if (
    hasValidationErrors(validateEditionMembership(contract))
    || !(data.createdAt instanceof Timestamp)
    || !(data.updatedAt instanceof Timestamp)
  ) {
    throw new Error('Edition membership data is invalid.')
  }
  return {
    ...contract,
    createdAt: data.createdAt.toDate(),
    updatedAt: data.updatedAt.toDate(),
  }
}

export class FirestoreMembershipRepository implements MembershipRepository {
  async getOwnMembership(editionId: string, userId: string) {
    const snapshot = await getDoc(doc(firestore, 'editions', editionId, 'memberships', userId))
    if (!snapshot.exists()) return null
    const membership = mapMembership(snapshot.data())
    if (membership.editionId !== editionId || membership.userId !== userId) {
      throw new Error('Edition membership scope is invalid.')
    }
    return membership
  }
}
