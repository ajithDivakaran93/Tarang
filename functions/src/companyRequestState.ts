import {
  Timestamp,
  type DocumentData,
  type DocumentSnapshot,
  type QuerySnapshot,
} from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'
import {
  hasValidationErrors,
  normalizeRequestedCompanyName,
  validateCompanyRequest,
  validateFirebaseIdentifier,
} from '../../src/features/membership/services/membershipValidation'
import type {
  CompanyRequestContract,
  CompanyRequestResolutionDecision,
  CompanyRequestStatus,
} from '../../src/features/membership/types/membership'
import { hasExactFields } from './backendValidation'

export interface CompanyRequestRecord extends CompanyRequestContract {
  requestId: string
  createdAt: Timestamp
  updatedAt: Timestamp
  resolvedAtTimestamp: Timestamp | null
}

export interface PendingCompanyRequestReservationRecord {
  editionId: string
  userId: string
  requestId: string
  normalizedRequestedName: string
  status: 'PENDING'
  createdAt: Timestamp
}

function requireCompanyRequestSnapshot(snapshot: DocumentSnapshot) {
  if (!snapshot.exists) throw new HttpsError('not-found', 'Company request was not found.')
  return snapshot.data() as DocumentData
}

export function parseCompanyRequest(
  snapshot: DocumentSnapshot,
  editionId: string,
): CompanyRequestRecord {
  const data = requireCompanyRequestSnapshot(snapshot)
  const requestIdError = validateFirebaseIdentifier(snapshot.id, 'Company request ID')
  const fields = [
    'editionId',
    'userId',
    'requestedName',
    'normalizedRequestedName',
    'status',
    'resolvedCompanyId',
    'createdAt',
    'updatedAt',
    'resolvedAt',
    'resolvedByUid',
  ]
  const hasLegacyFields = hasExactFields(data, fields)
  const hasDecisionFields = hasExactFields(data, [...fields, 'resolutionDecision'])
  if (
    requestIdError
    || (!hasLegacyFields && !hasDecisionFields)
    || typeof data.editionId !== 'string'
    || typeof data.userId !== 'string'
    || typeof data.requestedName !== 'string'
    || typeof data.normalizedRequestedName !== 'string'
    || typeof data.status !== 'string'
    || (data.resolutionDecision !== undefined
      && data.resolutionDecision !== null
      && typeof data.resolutionDecision !== 'string')
    || (data.resolvedCompanyId !== null && typeof data.resolvedCompanyId !== 'string')
    || (data.resolvedByUid !== null && typeof data.resolvedByUid !== 'string')
    || !(data.createdAt instanceof Timestamp)
    || !(data.updatedAt instanceof Timestamp)
    || (data.resolvedAt !== null && !(data.resolvedAt instanceof Timestamp))
  ) {
    throw new HttpsError('failed-precondition', 'Company request state is invalid.')
  }

  const contract: CompanyRequestContract = {
    editionId: data.editionId,
    userId: data.userId,
    requestedName: data.requestedName,
    normalizedRequestedName: data.normalizedRequestedName,
    status: data.status as CompanyRequestStatus,
    resolutionDecision: (data.resolutionDecision ?? null) as CompanyRequestResolutionDecision | null,
    resolvedCompanyId: data.resolvedCompanyId,
    resolvedAt: data.resolvedAt === null ? null : data.resolvedAt.toDate(),
    resolvedByUid: data.resolvedByUid,
  }
  if (contract.editionId !== editionId || hasValidationErrors(validateCompanyRequest(contract))) {
    throw new HttpsError('failed-precondition', 'Company request state is invalid.')
  }

  return {
    ...contract,
    requestId: snapshot.id,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    resolvedAtTimestamp: data.resolvedAt,
  }
}

export function parsePendingReservation(
  snapshot: DocumentSnapshot,
  editionId: string,
  uid: string,
): PendingCompanyRequestReservationRecord | null {
  if (!snapshot.exists) return null

  const data = snapshot.data() as DocumentData
  const requestIdValid = typeof data.requestId === 'string'
    && validateFirebaseIdentifier(data.requestId, 'Company request ID') === null
  const normalizedNameValid = typeof data.normalizedRequestedName === 'string'
    && data.normalizedRequestedName.length > 0
    && data.normalizedRequestedName.length <= 120
    && normalizeRequestedCompanyName(data.normalizedRequestedName) === data.normalizedRequestedName
  if (
    !hasExactFields(data, [
      'editionId',
      'userId',
      'requestId',
      'normalizedRequestedName',
      'status',
      'createdAt',
    ])
    || data.editionId !== editionId
    || data.userId !== uid
    || !requestIdValid
    || !normalizedNameValid
    || data.status !== 'PENDING'
    || !(data.createdAt instanceof Timestamp)
  ) {
    throw new HttpsError('failed-precondition', 'Pending company request reservation is invalid.')
  }

  return {
    editionId,
    userId: uid,
    requestId: data.requestId,
    normalizedRequestedName: data.normalizedRequestedName,
    status: 'PENDING',
    createdAt: data.createdAt,
  }
}

export function parsePendingCompanyRequests(
  snapshot: QuerySnapshot,
  editionId: string,
  uid: string,
) {
  return snapshot.docs.map((document) => {
    const request = parseCompanyRequest(document, editionId)
    if (request.userId !== uid || request.status !== 'PENDING') {
      throw new HttpsError('failed-precondition', 'Pending company request state is inconsistent.')
    }
    return request
  })
}

export function resolveActivePendingRequest(
  reservation: PendingCompanyRequestReservationRecord | null,
  pendingRequests: CompanyRequestRecord[],
) {
  if (!reservation) {
    if (pendingRequests.length > 0) {
      throw new HttpsError(
        'failed-precondition',
        'A pending company request exists without a valid reservation.',
      )
    }
    return null
  }

  if (pendingRequests.length !== 1) {
    throw new HttpsError('failed-precondition', 'Pending company request state is inconsistent.')
  }
  const pendingRequest = pendingRequests[0]
  if (
    pendingRequest.requestId !== reservation.requestId
    || pendingRequest.editionId !== reservation.editionId
    || pendingRequest.userId !== reservation.userId
    || pendingRequest.normalizedRequestedName !== reservation.normalizedRequestedName
  ) {
    throw new HttpsError('failed-precondition', 'Pending company request state is inconsistent.')
  }
  return pendingRequest
}

export function requireNoActiveCompanyRequest(
  reservationSnapshot: DocumentSnapshot,
  pendingSnapshot: QuerySnapshot,
  editionId: string,
  uid: string,
) {
  const reservation = parsePendingReservation(reservationSnapshot, editionId, uid)
  const pendingRequests = parsePendingCompanyRequests(pendingSnapshot, editionId, uid)
  if (resolveActivePendingRequest(reservation, pendingRequests)) {
    throw new HttpsError(
      'failed-precondition',
      'Withdraw the pending company request before joining with an existing company.',
    )
  }
}
