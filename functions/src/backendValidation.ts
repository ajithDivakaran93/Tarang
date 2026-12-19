import { isGender } from '../../src/features/auth/types/gender'
import {
  Timestamp,
  type DocumentData,
  type DocumentSnapshot,
} from 'firebase-admin/firestore'
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import {
  hasValidationErrors,
  normalizeRequestedCompanyName,
  validateEditionMembership,
  validateFirebaseIdentifier,
} from '../../src/features/membership/services/membershipValidation'
import type { EditionMembershipContract } from '../../src/features/membership/types/membership'

const USER_STATUSES = ['ACTIVE', 'SUSPENDED', 'DEACTIVATED'] as const
const EDITION_STATUSES = [
  'DRAFT',
  'CONFIGURATION',
  'REGISTRATION_OPEN',
  'REGISTRATION_CLOSED',
  'LIVE',
  'RESULT_FINALIZATION',
  'COMPLETED',
  'ARCHIVED',
] as const
const COMPANY_STATUSES = ['ACTIVE', 'INACTIVE'] as const
const E164_PATTERN = /^\+[1-9][0-9]{7,14}$/
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export interface CanonicalCompanyRecord {
  id: string
  name: string
  normalizedName: string
  status: (typeof COMPANY_STATUSES)[number]
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function hasExactFields(data: DocumentData, fields: readonly string[]) {
  const keys = Object.keys(data)
  return keys.length === fields.length && fields.every((field) => field in data)
}

function isHttpUrl(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

export function requireAuthenticatedUid(request: CallableRequest<unknown>) {
  const uid = request.auth?.uid
  if (!uid) throw new HttpsError('unauthenticated', 'Authentication is required.')

  const uidError = validateFirebaseIdentifier(uid, 'Authenticated user ID')
  if (uidError) throw new HttpsError('unauthenticated', 'Authenticated identity is invalid.')
  return uid
}

export function requireAdminUid(request: CallableRequest<unknown>) {
  const uid = requireAuthenticatedUid(request)
  if (request.auth?.token.admin !== true) {
    throw new HttpsError('permission-denied', 'Administrator authorization is required.')
  }
  return uid
}

export function requireEligibleGlobalUser(snapshot: DocumentSnapshot, uid: string) {
  if (!snapshot.exists) throw new HttpsError('not-found', 'Global user profile was not found.')

  const data = snapshot.data() as DocumentData
  const validStatus = USER_STATUSES.includes(data.status)
  const validEmail = data.email === null
    || (typeof data.email === 'string' && data.email.length <= 254 && EMAIL_PATTERN.test(data.email))
  const baseFields = [
    'uid',
    'mobileE164',
    'mobileVerified',
    'fullName',
    'email',
    'status',
    'profileCompleted',
    'createdAt',
    'updatedAt',
  ]
  const structurallyValid = (hasExactFields(data,baseFields)||hasExactFields(data,[...baseFields,'gender']))
    && (data.gender == null || isGender(data.gender))
    && data.uid === uid
    && typeof data.mobileE164 === 'string'
    && E164_PATTERN.test(data.mobileE164)
    && data.mobileVerified === true
    && (data.fullName === null || typeof data.fullName === 'string')
    && validEmail
    && validStatus
    && typeof data.profileCompleted === 'boolean'
    && data.createdAt instanceof Timestamp
    && data.updatedAt instanceof Timestamp

  if (!structurallyValid) {
    throw new HttpsError('failed-precondition', 'Global user profile is not valid for edition participation.')
  }
  if (data.status !== 'ACTIVE') {
    throw new HttpsError('permission-denied', 'This account is not eligible for edition participation.')
  }
  if (
    data.profileCompleted !== true
    || typeof data.fullName !== 'string'
    || data.fullName.trim().length === 0
    || data.fullName.length > 100
    || typeof data.email !== 'string'
    || !isGender(data.gender)
  ) {
    throw new HttpsError('failed-precondition', 'Complete the global profile before continuing.')
  }
}

export function requireEligibleEdition(snapshot: DocumentSnapshot, editionId: string) {
  if (!snapshot.exists) throw new HttpsError('not-found', 'Edition was not found.')

  const data = snapshot.data() as DocumentData
  if (
    data.id !== editionId
    || !EDITION_STATUSES.includes(data.status)
    || typeof data.isPublic !== 'boolean'
  ) {
    throw new HttpsError('failed-precondition', 'Edition configuration is invalid.')
  }
  if (data.status !== 'REGISTRATION_OPEN' || (data.isPublic !== true && data.isTest !== true)) {
    throw new HttpsError('failed-precondition', 'This edition is not open for public registration.')
  }
  const now = Timestamp.now().toMillis()
  const open = data.registrationOpenAt; const close = data.registrationCloseAt
  if ((open != null && !(open instanceof Timestamp)) || (close != null && !(close instanceof Timestamp))) throw new HttpsError('failed-precondition', 'Edition registration dates are invalid.')
  if (open instanceof Timestamp && now < open.toMillis()) throw new HttpsError('failed-precondition', 'Edition registration has not opened.')
  if (close instanceof Timestamp && now > close.toMillis()) throw new HttpsError('failed-precondition', 'Edition registration has closed.')
}

export function parseCanonicalCompany(
  snapshot: DocumentSnapshot,
  companyId: string,
): CanonicalCompanyRecord {
  if (!snapshot.exists) throw new HttpsError('not-found', 'Company was not found.')

  const data = snapshot.data() as DocumentData
  const canonicalName = typeof data.name === 'string' ? data.name.trim() : ''
  const structurallyValid = hasExactFields(data, [
    'id',
    'name',
    'normalizedName',
    'shortName',
    'status',
    'website',
    'createdAt',
    'updatedAt',
  ])
    && data.id === companyId
    && canonicalName.length > 0
    && canonicalName === data.name
    && canonicalName.length <= 120
    && data.normalizedName === normalizeRequestedCompanyName(canonicalName)
    && COMPANY_STATUSES.includes(data.status)
    && (data.shortName === null || (typeof data.shortName === 'string' && data.shortName.length <= 40))
    && (data.website === null || (
      typeof data.website === 'string'
      && data.website.length <= 300
      && isHttpUrl(data.website)
    ))
    && data.createdAt instanceof Timestamp
    && data.updatedAt instanceof Timestamp

  if (!structurallyValid) throw new HttpsError('failed-precondition', 'Company record is invalid.')

  return {
    id: companyId,
    name: canonicalName,
    normalizedName: data.normalizedName,
    status: data.status,
  }
}

export function requireEligibleCompany(snapshot: DocumentSnapshot, companyId: string) {
  const company = parseCanonicalCompany(snapshot, companyId)
  if (company.status !== 'ACTIVE') {
    throw new HttpsError('failed-precondition', 'The selected company is not active.')
  }
  return company.name
}

export function parseExistingMembership(snapshot: DocumentSnapshot, editionId: string, uid: string) {
  if (!snapshot.exists) return null

  const data = snapshot.data() as DocumentData
  if (
    typeof data.editionId !== 'string'
    || typeof data.userId !== 'string'
    || typeof data.tarangId !== 'string'
    || typeof data.companyId !== 'string'
    || typeof data.companyNameSnapshot !== 'string'
  ) {
    throw new HttpsError('failed-precondition', 'Existing edition membership is invalid.')
  }
  const contract: EditionMembershipContract = {
    editionId: data.editionId,
    userId: data.userId,
    tarangId: data.tarangId,
    companyId: data.companyId,
    companyNameSnapshot: data.companyNameSnapshot,
  }
  const fields = [
    'editionId',
    'userId',
    'tarangId',
    'companyId',
    'companyNameSnapshot',
    'createdAt',
    'updatedAt',
  ] as const

  if (
    !hasExactFields(data, fields)
    || contract.editionId !== editionId
    || contract.userId !== uid
    || hasValidationErrors(validateEditionMembership(contract))
    || !(data.createdAt instanceof Timestamp)
    || !(data.updatedAt instanceof Timestamp)
  ) {
    throw new HttpsError('failed-precondition', 'Existing edition membership is invalid.')
  }

  return contract
}

export function throwSanitizedCallableError(error: unknown, message: string): never {
  if (error instanceof HttpsError) throw error
  throw new HttpsError('internal', message)
}
