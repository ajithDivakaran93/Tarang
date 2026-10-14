import { normalizeCompanyName } from '../../company/services/companyValidation'
import {
  COMPANY_REQUEST_RESOLUTION_DECISIONS,
  COMPANY_REQUEST_STATUSES,
  type CompanyRequestContract,
  type CompanyRequestStatus,
  type EditionMembershipContract,
  type ParticipantIdentityPolicyContract,
} from '../types/membership'

export const MAX_FIREBASE_IDENTIFIER_LENGTH = 128
export const MAX_TARANG_ID_LENGTH = 80
export const MAX_COMPANY_NAME_LENGTH = 120
export const MIN_TARANG_ID_PREFIX_LENGTH = 2
export const MAX_TARANG_ID_PREFIX_LENGTH = 24
export const MIN_SEQUENCE_PADDING = 1
export const MAX_SEQUENCE_PADDING = 12
export const DEFAULT_STARTING_SEQUENCE = 1

const FIREBASE_IDENTIFIER_PATTERN = /^[^/\s]+$/
const TARANG_ID_PREFIX_PATTERN = /^[A-Z0-9]+$/

export type ValidationErrors = Record<string, string>

export function validateFirebaseIdentifier(value: string, label: string) {
  const trimmed = value.trim()
  if (!trimmed) return `${label} is required.`
  if (value !== trimmed || !FIREBASE_IDENTIFIER_PATTERN.test(value)) {
    return `${label} must not contain whitespace or slashes.`
  }
  if (value.length > MAX_FIREBASE_IDENTIFIER_LENGTH) {
    return `${label} must be ${MAX_FIREBASE_IDENTIFIER_LENGTH} characters or fewer.`
  }
  return null
}

function validateRequiredText(value: string, label: string, maxLength: number) {
  const trimmed = value.trim()
  if (!trimmed) return `${label} is required.`
  if (trimmed.length > maxLength) return `${label} must be ${maxLength} characters or fewer.`
  return null
}

export function normalizeRequestedCompanyName(value: string) {
  return normalizeCompanyName(value)
}

export function validateRequestedCompanyName(value: string) {
  return validateRequiredText(value, 'Requested company name', MAX_COMPANY_NAME_LENGTH)
}

export function validateEditionMembership(input: EditionMembershipContract) {
  const errors: ValidationErrors = {}
  const editionIdError = validateFirebaseIdentifier(input.editionId, 'Edition ID')
  const userIdError = validateFirebaseIdentifier(input.userId, 'User ID')
  const companyIdError = validateFirebaseIdentifier(input.companyId, 'Company ID')
  const tarangIdError = validateRequiredText(input.tarangId, 'Tarang ID', MAX_TARANG_ID_LENGTH)
  const companyNameError = validateRequiredText(
    input.companyNameSnapshot,
    'Company name snapshot',
    MAX_COMPANY_NAME_LENGTH,
  )

  if (editionIdError) errors.editionId = editionIdError
  if (userIdError) errors.userId = userIdError
  if (companyIdError) errors.companyId = companyIdError
  if (tarangIdError) errors.tarangId = tarangIdError
  if (companyNameError) errors.companyNameSnapshot = companyNameError
  return errors
}

export function validateCompanyRequest(input: CompanyRequestContract) {
  const errors: ValidationErrors = {}
  const editionIdError = validateFirebaseIdentifier(input.editionId, 'Edition ID')
  const userIdError = validateFirebaseIdentifier(input.userId, 'User ID')
  const requestedNameError = validateRequestedCompanyName(input.requestedName)

  if (editionIdError) errors.editionId = editionIdError
  if (userIdError) errors.userId = userIdError
  if (requestedNameError) errors.requestedName = requestedNameError

  const expectedNormalizedName = normalizeRequestedCompanyName(input.requestedName)
  if (!input.normalizedRequestedName || input.normalizedRequestedName !== expectedNormalizedName) {
    errors.normalizedRequestedName = 'Normalized company name must match the requested company name.'
  }

  if (!COMPANY_REQUEST_STATUSES.includes(input.status)) {
    errors.status = 'Company request status is invalid.'
    return errors
  }

  if (input.status === 'PENDING') {
    if (
      input.resolutionDecision !== null
      || input.resolvedCompanyId !== null
      || input.resolvedAt !== null
      || input.resolvedByUid !== null
    ) {
      errors.resolution = 'Pending company requests cannot contain resolution details.'
    }
    return errors
  }

  if (!(input.resolvedAt instanceof Date) || Number.isNaN(input.resolvedAt.getTime())) {
    errors.resolvedAt = 'Terminal company requests require a valid resolution time.'
  }
  const resolverError = input.resolvedByUid === null
    ? 'Terminal company requests require a resolving user.'
    : validateFirebaseIdentifier(input.resolvedByUid, 'Resolving user ID')
  if (resolverError) errors.resolvedByUid = resolverError

  if (
    input.resolutionDecision !== null
    && !COMPANY_REQUEST_RESOLUTION_DECISIONS.includes(input.resolutionDecision)
  ) {
    errors.resolutionDecision = 'Company request resolution decision is invalid.'
  }

  if (input.status === 'APPROVED') {
    if (
      input.resolutionDecision !== 'APPROVE_EXISTING'
      && input.resolutionDecision !== 'APPROVE_NEW'
    ) {
      errors.resolutionDecision = 'Approved requests require an approval decision.'
    }
    const companyIdError = input.resolvedCompanyId === null
      ? 'Approved company requests require a resolved company.'
      : validateFirebaseIdentifier(input.resolvedCompanyId, 'Resolved company ID')
    if (companyIdError) errors.resolvedCompanyId = companyIdError
  } else {
    const expectedDecision = input.status === 'REJECTED' ? 'REJECT' : 'WITHDRAW'
    // Legacy withdrawn history predates this audit field and remains readable.
    if (input.resolutionDecision !== expectedDecision && !(
      input.status === 'WITHDRAWN' && input.resolutionDecision === null
    )) {
      errors.resolutionDecision = `${input.status} requests require the matching resolution decision.`
    }
    if (input.resolvedCompanyId !== null) {
      errors.resolvedCompanyId = 'Rejected or withdrawn requests cannot reference a resolved company.'
    }
  }

  return errors
}

export function isValidCompanyRequestTransition(
  current: CompanyRequestStatus,
  next: CompanyRequestStatus,
) {
  return current === 'PENDING' && next !== 'PENDING' && COMPANY_REQUEST_STATUSES.includes(next)
}

export function validateTarangIdPolicy(input: ParticipantIdentityPolicyContract) {
  const errors: ValidationErrors = {}
  const editionIdError = validateFirebaseIdentifier(input.editionId, 'Edition ID')
  if (editionIdError) errors.editionId = editionIdError

  if (
    input.prefix.length < MIN_TARANG_ID_PREFIX_LENGTH
    || input.prefix.length > MAX_TARANG_ID_PREFIX_LENGTH
    || !TARANG_ID_PREFIX_PATTERN.test(input.prefix)
  ) {
    errors.prefix = `Prefix must contain ${MIN_TARANG_ID_PREFIX_LENGTH}-${MAX_TARANG_ID_PREFIX_LENGTH} uppercase letters or numbers.`
  }

  if (
    !Number.isInteger(input.sequencePadding)
    || input.sequencePadding < MIN_SEQUENCE_PADDING
    || input.sequencePadding > MAX_SEQUENCE_PADDING
  ) {
    errors.sequencePadding = `Sequence padding must be an integer from ${MIN_SEQUENCE_PADDING} to ${MAX_SEQUENCE_PADDING}.`
  }

  if (!Number.isSafeInteger(input.startingSequence) || input.startingSequence < DEFAULT_STARTING_SEQUENCE) {
    errors.startingSequence = `Starting sequence must be a safe integer of at least ${DEFAULT_STARTING_SEQUENCE}.`
  } else if (
    Number.isInteger(input.sequencePadding)
    && input.sequencePadding >= MIN_SEQUENCE_PADDING
    && input.sequencePadding <= MAX_SEQUENCE_PADDING
    && String(input.startingSequence).length > input.sequencePadding
  ) {
    errors.startingSequence = 'Starting sequence must fit within the configured sequence padding.'
  }

  return errors
}

export function hasValidationErrors(errors: ValidationErrors) {
  return Object.keys(errors).length > 0
}
