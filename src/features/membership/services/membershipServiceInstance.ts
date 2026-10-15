import { FirestoreMembershipRepository } from '../repositories/FirestoreMembershipRepository'
import { MembershipService } from './MembershipService'

export const membershipService = new MembershipService(new FirestoreMembershipRepository())
