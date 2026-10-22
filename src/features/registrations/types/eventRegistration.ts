import type { Timestamp } from 'firebase/firestore'

export const REGISTRATION_TYPES = ['INDIVIDUAL', 'GROUP'] as const
export const REGISTRATION_ORIGINS = ['PARTICIPANT', 'COMPANY'] as const
export const REGISTRATION_STATUSES = [
  'PENDING_MEMBER_CONFIRMATION',
  'PENDING_PAYMENT',
  'CONFIRMED',
  'CANCELLED',
  'DECLINED',
  'EXPIRED',
] as const
export const PAYMENT_STATUSES = [
  'NOT_REQUIRED',
  'NOT_STARTED',
  'PENDING',
  'PAID',
  'FAILED',
  'EXPIRED',
] as const

export type EventRegistrationType = (typeof REGISTRATION_TYPES)[number]
export type EventRegistrationOrigin = (typeof REGISTRATION_ORIGINS)[number]
export type EventRegistrationStatus = (typeof REGISTRATION_STATUSES)[number]
export type RegistrationPaymentStatus = (typeof PAYMENT_STATUSES)[number]

export interface RegistrationPaymentResponsibility {
  type: 'PARTICIPANT' | 'COMPANY'
  userId: string | null
  companyId: string | null
  batchId: string | null
}

export interface EventRegistrationContract {
  id: string
  editionId: string
  eventId: string
  eventCodeSnapshot: string
  eventNameSnapshot: string
  type: EventRegistrationType
  participantIds: string[]
  participantTarangIds: string[]
  confirmedParticipantIds: string[]
  pendingParticipantIds: string[]
  initiatorUserId: string
  companyId: string
  companyNameSnapshot: string
  origin: EventRegistrationOrigin
  paymentResponsibility: RegistrationPaymentResponsibility
  paymentOrderId: string | null
  amountPaise: number
  currency: 'INR'
  status: EventRegistrationStatus
  paymentStatus: RegistrationPaymentStatus
  idempotencyKey: string
  expiresAt: Date | null
  cancelledAt: Date | null
  cancelledByUid: string | null
}

export interface EventRegistration extends EventRegistrationContract {
  createdAt: Date
  updatedAt: Date
}

export interface EventRegistrationDocument extends Omit<
  EventRegistrationContract,
  'expiresAt' | 'cancelledAt'
> {
  expiresAt: Timestamp | null
  cancelledAt: Timestamp | null
  createdAt: Timestamp
  updatedAt: Timestamp
}

export interface CreateIndividualRegistrationInput {
  editionId: string
  eventId: string
  idempotencyKey: string
}

export interface CreateGroupRegistrationInput extends CreateIndividualRegistrationInput {
  memberTarangIds: string[]
}

export interface RegistrationMutationResult {
  registration: EventRegistrationContract & {
    createdAt: string
    updatedAt: string
  }
}
