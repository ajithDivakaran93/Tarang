import { requireTestAccess } from './testEditionAccess'
import {
  FieldValue,
  type Firestore,
} from 'firebase-admin/firestore'
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import {
  hasValidationErrors,
  normalizeRequestedCompanyName,
  validateCompanyRequest,
  validateFirebaseIdentifier,
  validateRequestedCompanyName,
} from '../../src/features/membership/services/membershipValidation'
import type { CompanyRequestContract } from '../../src/features/membership/types/membership'
import {
  isRecord,
  parseCanonicalCompany,
  parseExistingMembership,
  requireAuthenticatedUid,
  requireEligibleEdition,
  requireEligibleGlobalUser,
  throwSanitizedCallableError,
} from './backendValidation'
import {
  parseCompanyRequest,
  parsePendingCompanyRequests,
  parsePendingReservation,
  resolveActivePendingRequest,
} from './companyRequestState'

export interface SubmitCompanyRequestInput {
  editionId: string
  requestedName: string
}

export interface WithdrawCompanyRequestInput {
  editionId: string
  requestId: string
}

export interface CompanyRequestResult {
  requestId: string
  editionId: string
  requestedName: string
  status: 'PENDING' | 'WITHDRAWN'
}

function invalidArgument(message: string): never {
  throw new HttpsError('invalid-argument', message)
}

function requireExactInputFields(data: Record<string, unknown>, fields: readonly string[]) {
  const keys = Object.keys(data)
  if (keys.length !== fields.length || !fields.every((field) => field in data)) {
    invalidArgument(`Request data must contain only ${fields.join(' and ')}.`)
  }
}

function parseSubmitInput(data: unknown): SubmitCompanyRequestInput & { normalizedRequestedName: string } {
  if (!isRecord(data)) invalidArgument('Request data must contain editionId and requestedName.')
  requireExactInputFields(data, ['editionId', 'requestedName'])
  if (typeof data.editionId !== 'string') invalidArgument('Edition ID is required.')
  if (typeof data.requestedName !== 'string') invalidArgument('Requested company name is required.')

  const editionIdError = validateFirebaseIdentifier(data.editionId, 'Edition ID')
  if (editionIdError) invalidArgument(editionIdError)

  const requestedName = data.requestedName.trim()
  const normalizedRequestedName = normalizeRequestedCompanyName(requestedName)
  const requestedNameError = validateRequestedCompanyName(requestedName)
  if (requestedNameError) invalidArgument(requestedNameError)

  return { editionId: data.editionId, requestedName, normalizedRequestedName }
}

function parseWithdrawInput(data: unknown): WithdrawCompanyRequestInput {
  if (!isRecord(data)) invalidArgument('Request data must contain editionId and requestId.')
  requireExactInputFields(data, ['editionId', 'requestId'])
  if (typeof data.editionId !== 'string') invalidArgument('Edition ID is required.')
  if (typeof data.requestId !== 'string') invalidArgument('Company request ID is required.')

  const editionIdError = validateFirebaseIdentifier(data.editionId, 'Edition ID')
  if (editionIdError) invalidArgument(editionIdError)
  const requestIdError = validateFirebaseIdentifier(data.requestId, 'Company request ID')
  if (requestIdError) invalidArgument(requestIdError)
  return { editionId: data.editionId, requestId: data.requestId }
}

function toResult(
  requestId: string,
  request: Pick<CompanyRequestContract, 'editionId' | 'requestedName' | 'status'>,
): CompanyRequestResult {
  if (request.status !== 'PENDING' && request.status !== 'WITHDRAWN') {
    throw new HttpsError('failed-precondition', 'Company request status cannot be returned by this operation.')
  }
  return {
    requestId,
    editionId: request.editionId,
    requestedName: request.requestedName,
    status: request.status,
  }
}

export function createSubmitCompanyRequestHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>): Promise<CompanyRequestResult> => {
    const uid = requireAuthenticatedUid(request)
    const input = parseSubmitInput(request.data)
    try {
      const userRef = database.doc(`users/${uid}`)
      const editionRef = database.doc(`editions/${input.editionId}`)
      const membershipRef = database.doc(`editions/${input.editionId}/memberships/${uid}`)
      const reservationRef = database.doc(
        `editions/${input.editionId}/companyRequestReservations/${uid}`,
      )
      const requests = database.collection(`editions/${input.editionId}/companyRequests`)
      const pendingQuery = requests
        .where('userId', '==', uid)
        .where('status', '==', 'PENDING')
        .limit(2)
      const companyMatchesQuery = database.collection('companies')
        .where('normalizedName', '==', input.normalizedRequestedName)
        .where('status', '==', 'ACTIVE')
        .limit(1)
      const newRequestRef = requests.doc()

      return await database.runTransaction(async (transaction) => {
        const [
          userSnapshot,
          editionSnapshot,
          membershipSnapshot,
          reservationSnapshot,
          pendingSnapshot,
          companyMatchesSnapshot,
        ] = await Promise.all([
          transaction.get(userRef),
          transaction.get(editionRef),
          transaction.get(membershipRef),
          transaction.get(reservationRef),
          transaction.get(pendingQuery),
          transaction.get(companyMatchesQuery),
        ])

        requireEligibleGlobalUser(userSnapshot, uid)
        await requireTestAccess(database, input.editionId, [uid], transaction)
        requireEligibleEdition(editionSnapshot, input.editionId)
        if (parseExistingMembership(membershipSnapshot, input.editionId, uid)) {
          throw new HttpsError('failed-precondition', 'Edition membership already exists.')
        }

        const reservation = parsePendingReservation(
          reservationSnapshot,
          input.editionId,
          uid,
        )
        const pendingRequests = parsePendingCompanyRequests(pendingSnapshot, input.editionId, uid)
        const pendingRequest = resolveActivePendingRequest(reservation, pendingRequests)
        if (pendingRequest) {
          if (pendingRequest.normalizedRequestedName === input.normalizedRequestedName) {
            return toResult(pendingRequest.requestId, pendingRequest)
          }
          throw new HttpsError(
            'already-exists',
            'A different company request is already pending for this edition.',
          )
        }

        for (const companySnapshot of companyMatchesSnapshot.docs) {
          const company = parseCanonicalCompany(companySnapshot, companySnapshot.id)
          if (company.status !== 'ACTIVE') {
            throw new HttpsError('failed-precondition', 'Matching Company Master state is invalid.')
          }
          throw new HttpsError(
            'already-exists',
            'An active company with this name already exists. Select it to join the edition.',
          )
        }

        const contract: CompanyRequestContract = {
          editionId: input.editionId,
          userId: uid,
          requestedName: input.requestedName,
          normalizedRequestedName: input.normalizedRequestedName,
          status: 'PENDING',
          resolutionDecision: null,
          resolvedCompanyId: null,
          resolvedAt: null,
          resolvedByUid: null,
        }
        if (hasValidationErrors(validateCompanyRequest(contract))) {
          throw new HttpsError('failed-precondition', 'Generated company request is invalid.')
        }

        transaction.create(newRequestRef, {
          ...contract,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        })
        transaction.create(reservationRef, {
          editionId: input.editionId,
          userId: uid,
          requestId: newRequestRef.id,
          normalizedRequestedName: input.normalizedRequestedName,
          status: 'PENDING',
          createdAt: FieldValue.serverTimestamp(),
        })

        return toResult(newRequestRef.id, contract)
      })
    } catch (error) {
      throwSanitizedCallableError(error, 'Unable to submit the company request at the moment.')
    }
  }
}

export function createWithdrawCompanyRequestHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>): Promise<CompanyRequestResult> => {
    const uid = requireAuthenticatedUid(request)
    const input = parseWithdrawInput(request.data)
    try {
      const userRef = database.doc(`users/${uid}`)
      const requestRef = database.doc(
        `editions/${input.editionId}/companyRequests/${input.requestId}`,
      )
      const reservationRef = database.doc(
        `editions/${input.editionId}/companyRequestReservations/${uid}`,
      )
      const pendingQuery = database.collection(`editions/${input.editionId}/companyRequests`)
        .where('userId', '==', uid)
        .where('status', '==', 'PENDING')
        .limit(2)

      return await database.runTransaction(async (transaction) => {
        const [userSnapshot, requestSnapshot, reservationSnapshot, pendingSnapshot] = await Promise.all([
          transaction.get(userRef),
          transaction.get(requestRef),
          transaction.get(reservationRef),
          transaction.get(pendingQuery),
        ])

        requireEligibleGlobalUser(userSnapshot, uid)
        await requireTestAccess(database, input.editionId, [uid], transaction)
        const companyRequest = parseCompanyRequest(requestSnapshot, input.editionId)
        if (companyRequest.userId !== uid) {
          throw new HttpsError('permission-denied', 'This company request belongs to another user.')
        }

        const reservation = parsePendingReservation(
          reservationSnapshot,
          input.editionId,
          uid,
        )
        const pendingRequests = parsePendingCompanyRequests(pendingSnapshot, input.editionId, uid)
        const activeRequest = resolveActivePendingRequest(reservation, pendingRequests)

        if (companyRequest.status === 'WITHDRAWN') {
          if (reservation?.requestId === companyRequest.requestId || companyRequest.resolvedByUid !== uid) {
            throw new HttpsError('failed-precondition', 'Withdrawn company request history is inconsistent.')
          }
          return toResult(companyRequest.requestId, companyRequest)
        }
        if (companyRequest.status === 'APPROVED' || companyRequest.status === 'REJECTED') {
          throw new HttpsError('failed-precondition', 'Resolved company requests cannot be withdrawn.')
        }
        if (!activeRequest || activeRequest.requestId !== companyRequest.requestId) {
          throw new HttpsError('failed-precondition', 'Pending company request reservation is inconsistent.')
        }

        transaction.update(requestRef, {
          status: 'WITHDRAWN',
          resolutionDecision: 'WITHDRAW',
          updatedAt: FieldValue.serverTimestamp(),
          resolvedAt: FieldValue.serverTimestamp(),
          resolvedByUid: uid,
        })
        transaction.delete(reservationRef)

        return toResult(companyRequest.requestId, {
          ...companyRequest,
          status: 'WITHDRAWN',
        })
      })
    } catch (error) {
      throwSanitizedCallableError(error, 'Unable to withdraw the company request at the moment.')
    }
  }
}
