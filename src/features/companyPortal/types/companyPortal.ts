import type { EventRegistrationType, EventRegistrationOrigin, EventRegistrationStatus, RegistrationPaymentStatus } from '../../registrations/types/eventRegistration'

export const COMPANY_ACCOUNT_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'REVOKED'] as const
export const COMPANY_ROLES = ['COMPANY_ADMIN', 'HR'] as const
export const COMPANY_ASSOCIATE_STATUSES = ['PENDING_VERIFICATION', 'VERIFIED', 'REVOKED'] as const
export const COMPANY_INVITATION_TYPES = ['ASSOCIATE', 'REPRESENTATIVE'] as const
export const COMPANY_INVITATION_STATUSES = ['ACTIVE', 'ACCEPTED', 'REVOKED'] as const
export const COMPANY_BATCH_STATUSES = ['DRAFT', 'AWAITING_CONSENT', 'READY_FOR_PAYMENT', 'PENDING_PAYMENT', 'CONFIRMED', 'EXPIRED', 'CANCELLED'] as const
export const COMPANY_CONSENT_STATUSES = ['PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED', 'EXPIRED'] as const

export type CompanyAccountStatus = (typeof COMPANY_ACCOUNT_STATUSES)[number]
export type CompanyRole = (typeof COMPANY_ROLES)[number]
export type CompanyAssociateStatus = (typeof COMPANY_ASSOCIATE_STATUSES)[number]
export type CompanyInvitationType = (typeof COMPANY_INVITATION_TYPES)[number]
export type CompanyInvitationStatus = (typeof COMPANY_INVITATION_STATUSES)[number]
export type CompanyBatchStatus = (typeof COMPANY_BATCH_STATUSES)[number]
export type CompanyConsentStatus = (typeof COMPANY_CONSENT_STATUSES)[number]

export interface CompanyAccountSummary {
  editionId: string
  companyId: string
  companyName: string
  status: CompanyAccountStatus
  requestedByUid: string
  /** Available in admin account directory only. */
  requesterName?: string | null
  approvedByUid: string | null
  reviewedAt: string | null
  role: CompanyRole | null
}

export interface CompanyAssociateSummary {
  editionId: string
  companyId: string
  userId: string
  fullName: string
  tarangId: string
  status: CompanyAssociateStatus
  verifiedByUid: string | null
}

export interface CompanyInvitationSummary {
  id: string
  editionId: string
  companyId: string
  type: CompanyInvitationType
  status: CompanyInvitationStatus
  expiresAt: string
  acceptedByUid: string | null
}

export interface CompanyBatchItemInput {
  eventId: string
  participantUserIds: string[]
}

export interface CompanyBatchValidationItem {
  index: number
  eventId: string
  valid: boolean
  message: string | null
  amountPaise: number | null
}

export interface CompanyBatchPreview {
  editionId: string
  companyId: string
  currency: 'INR'
  totalAmountPaise: number
  items: CompanyBatchValidationItem[]
}

export interface CompanyPortalSnapshot {
  accounts: CompanyAccountSummary[]
  associates: CompanyAssociateSummary[]
  invitations: CompanyInvitationSummary[]
  batches: Array<{
    id: string
    editionId: string
    companyId: string
    registrationMode?: 'HR_ROSTER'
    status: CompanyBatchStatus
    itemCount: number
    totalAmountPaise: number
    currency: 'INR'
    paymentOrderId: string | null
    expiresAt: string | null
    registrationIds: string[]
    consentRequiredCount: number
    consentAcceptedCount: number
    consentDeclinedCount: number
    failureReason: string | null
    items: Array<CompanyBatchItemInput & { amountPaise: number }>
  }>
}

export interface CompanyBatchSubmissionResult {
  editionId: string
  companyId: string
  batchId: string
  status: CompanyBatchStatus
  registrationIds: string[]
  consentRequiredCount: number
  consentAcceptedCount: number
  totalAmountPaise: number
  currency: 'INR'
  expiresAt: string | null
}

export interface CompanyCheckoutPreparation extends CompanyBatchSubmissionResult {
  paymentResponsibility: { type: 'COMPANY'; companyId: string; batchId: string }
  paymentOrderId: null
}

/** Read-only directory; edition membership is not HR verification. */
export interface CompanyDirectoryEmployee {
  userId: string
  tarangId: string
  fullName: string
}
export interface CompanyDirectoryRegistration {
  id: string
  eventId: string
  eventName: string
  type: EventRegistrationType
  origin: EventRegistrationOrigin
  participantTarangIds: string[]
  participantNames?: string[]
  status: EventRegistrationStatus
  paymentStatus: RegistrationPaymentStatus
  amountPaise: number
}
export interface CompanyDirectoryPage {
  employees: CompanyDirectoryEmployee[]
  registrations: CompanyDirectoryRegistration[]
  nextCursor: string | null
}
