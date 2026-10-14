import type { Timestamp } from 'firebase/firestore'

export const COMPANY_REQUEST_STATUSES = [
  'PENDING',
  'APPROVED',
  'REJECTED',
  'WITHDRAWN',
] as const

export type CompanyRequestStatus = (typeof COMPANY_REQUEST_STATUSES)[number]

export const COMPANY_REQUEST_RESOLUTION_DECISIONS = [
  'APPROVE_EXISTING',
  'APPROVE_NEW',
  'REJECT',
  'WITHDRAW',
] as const

export type CompanyRequestResolutionDecision =
  (typeof COMPANY_REQUEST_RESOLUTION_DECISIONS)[number]

export interface EditionMembershipContract {
  editionId: string
  userId: string
  tarangId: string
  companyId: string
  companyNameSnapshot: string
}

export interface EditionMembership extends EditionMembershipContract {
  createdAt: Date
  updatedAt: Date
}

export interface EditionMembershipDocument extends EditionMembershipContract {
  createdAt: Timestamp
  updatedAt: Timestamp
}

export interface CompanyRequestContract {
  editionId: string
  userId: string
  requestedName: string
  normalizedRequestedName: string
  status: CompanyRequestStatus
  resolutionDecision: CompanyRequestResolutionDecision | null
  resolvedCompanyId: string | null
  resolvedAt: Date | null
  resolvedByUid: string | null
}

export interface CompanyRequest extends CompanyRequestContract {
  id: string
  createdAt: Date
  updatedAt: Date
}

export interface CompanyRequestDocument extends Omit<CompanyRequestContract, 'resolvedAt'> {
  createdAt: Timestamp
  updatedAt: Timestamp
  resolvedAt: Timestamp | null
}

export interface CreateCompanyRequestContract {
  editionId: string
  requestedName: string
}

export interface ParticipantIdentityPolicyContract {
  editionId: string
  prefix: string
  sequencePadding: number
  startingSequence: number
}

export interface ParticipantIdentityPolicy extends ParticipantIdentityPolicyContract {
  createdAt: Date
  updatedAt: Date
}

export interface ParticipantIdentityPolicyDocument extends ParticipantIdentityPolicyContract {
  createdAt: Timestamp
  updatedAt: Timestamp
}

/** Backend-only state used by the trusted transactional Tarang ID allocator. */
export interface TarangIdAllocatorDocument {
  editionId: string
  nextSequence: number
  updatedAt: Timestamp
}

/**
 * Backend-only uniqueness reservation. Submission creates one at the deterministic
 * user path while a PENDING request exists; withdrawal removes only its matching
 * reservation. Historical request documents remain.
 */
export interface PendingCompanyRequestReservationDocument {
  editionId: string
  userId: string
  requestId: string
  normalizedRequestedName: string
  status: 'PENDING'
  createdAt: Timestamp
}
