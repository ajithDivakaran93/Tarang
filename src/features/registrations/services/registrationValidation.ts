import {
  PAYMENT_STATUSES,
  REGISTRATION_STATUSES,
  REGISTRATION_TYPES,
  type EventRegistrationContract,
} from '../types/eventRegistration'

const IDEMPOTENCY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{15,127}$/
const TARANG_ID_PATTERN = /^[A-Z0-9][A-Z0-9-]{2,39}$/

export function validateIdempotencyKey(value: string) {
  if (!IDEMPOTENCY_PATTERN.test(value)) return 'Request key must contain 16–128 safe characters.'
  return null
}

export function validateMemberTarangIds(values: string[]) {
  if (values.length > 49) return 'A group may include at most 50 participants including the initiator.'
  if (values.some((value) => !TARANG_ID_PATTERN.test(value))) return 'Enter valid Tarang IDs using letters, numbers and hyphens.'
  if (new Set(values).size !== values.length) return 'Each Tarang ID may appear only once.'
  return null
}

export function validateEventRegistrationContract(value: EventRegistrationContract) {
  const errors: string[] = []
  if (!value.id || !value.editionId || !value.eventId) errors.push('Registration identity is invalid.')
  if (!REGISTRATION_TYPES.includes(value.type)) errors.push('Registration type is invalid.')
  if (!REGISTRATION_STATUSES.includes(value.status)) errors.push('Registration status is invalid.')
  if (!PAYMENT_STATUSES.includes(value.paymentStatus)) errors.push('Payment status is invalid.')
  if (value.origin !== 'PARTICIPANT' && value.origin !== 'COMPANY') errors.push('Registration origin is invalid.')
  if (value.origin === 'PARTICIPANT' && (
    value.paymentResponsibility.type !== 'PARTICIPANT'
    || value.paymentResponsibility.userId !== value.initiatorUserId
    || value.paymentResponsibility.companyId !== null
    || value.paymentResponsibility.batchId !== null
  )) errors.push('Payment responsibility is invalid for a participant entry.')
  if (value.origin === 'COMPANY' && (
    value.paymentResponsibility.type !== 'COMPANY'
    || value.paymentResponsibility.userId !== null
    || value.paymentResponsibility.companyId !== value.companyId
    || !value.paymentResponsibility.batchId
  )) errors.push('Payment responsibility is invalid for a company entry.')
  if (value.paymentOrderId !== null && (typeof value.paymentOrderId !== 'string' || !/^[a-f0-9]{64}$/.test(value.paymentOrderId) || value.origin !== 'PARTICIPANT' || value.amountPaise <= 0)) errors.push('Payment order reference is invalid.')
  if (!Number.isSafeInteger(value.amountPaise) || value.amountPaise < 0) errors.push('Registration amount is invalid.')
  if (value.currency !== 'INR') errors.push('Registration currency is invalid.')
  if (value.participantIds.length === 0 || new Set(value.participantIds).size !== value.participantIds.length) errors.push('Participant list is invalid.')
  if (value.participantTarangIds.length !== value.participantIds.length) errors.push('Participant identifiers are invalid.')
  if (value.origin === 'PARTICIPANT' && !value.participantIds.includes(value.initiatorUserId)) errors.push('Initiator must be a participant for participant-origin entries.')
  if (value.type === 'INDIVIDUAL' && value.participantIds.length !== 1) errors.push('Individual entries require one participant.')
  if (value.status === 'PENDING_MEMBER_CONFIRMATION'
    && value.origin === 'PARTICIPANT'
    && value.pendingParticipantIds.length === 0) {
    errors.push('Pending group entry must have pending participants.')
  }
  if (value.status === 'CONFIRMED' && value.confirmedParticipantIds.length !== value.participantIds.length) errors.push('Confirmed entry must have all participants confirmed.')
  if (value.status === 'PENDING_PAYMENT' && (value.paymentStatus === 'PAID' || (value.origin === 'PARTICIPANT' && value.amountPaise === 0))) errors.push('Pending payment state is invalid.')
  return errors
}

export function canCancelEventRegistration(status: EventRegistrationContract['status']) {
  return status === 'PENDING_MEMBER_CONFIRMATION' || status === 'PENDING_PAYMENT'
}
