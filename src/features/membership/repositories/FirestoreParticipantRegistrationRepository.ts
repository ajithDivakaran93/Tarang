import { FirebaseError } from 'firebase/app'
import {
  collection,
  getDocs,
  limit,
  query,
  Timestamp,
  where,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { firestore, functions } from '@/lib/firebase'
import { normalizeCompanyName, validateCompanyInput } from '@/features/company/services/companyValidation'
import type { Company } from '@/features/company/types/company'
import {
  hasValidationErrors,
  validateCompanyRequest,
  validateEditionMembership,
} from '../services/membershipValidation'
import type {
  CompanyRequest,
  CompanyRequestContract,
  EditionMembershipContract,
} from '../types/membership'
import {
  ParticipantRegistrationRepositoryError,
  type CompanyRequestActionResult,
  type ParticipantRegistrationRepository,
} from './ParticipantRegistrationRepository'

const COMPANY_FIELDS = [
  'id', 'name', 'normalizedName', 'shortName', 'status', 'website', 'createdAt', 'updatedAt',
] as const

const REQUEST_FIELDS = [
  'editionId', 'userId', 'requestedName', 'normalizedRequestedName', 'status',
  'resolutionDecision', 'resolvedCompanyId', 'resolvedAt', 'resolvedByUid', 'createdAt', 'updatedAt',
] as const

function hasExactFields(data: DocumentData, fields: readonly string[]) {
  const keys = Object.keys(data)
  return keys.length === fields.length && fields.every((field) => field in data)
}

function mapActiveCompany(snapshot: QueryDocumentSnapshot<DocumentData>): Company {
  const data = snapshot.data()
  if (
    !hasExactFields(data, COMPANY_FIELDS)
    || typeof data.id !== 'string'
    || data.id !== snapshot.id
    || typeof data.name !== 'string'
    || typeof data.normalizedName !== 'string'
    || (data.shortName !== null && typeof data.shortName !== 'string')
    || data.status !== 'ACTIVE'
    || (data.website !== null && typeof data.website !== 'string')
    || !(data.createdAt instanceof Timestamp)
    || !(data.updatedAt instanceof Timestamp)
    || normalizeCompanyName(data.name) !== data.normalizedName
    || Object.keys(validateCompanyInput({
      name: data.name,
      shortName: data.shortName ?? '',
      website: data.website ?? '',
    })).length > 0
  ) {
    throw new Error('Company Master data is invalid.')
  }
  return {
    id: data.id,
    name: data.name,
    normalizedName: data.normalizedName,
    shortName: data.shortName,
    status: 'ACTIVE',
    website: data.website,
    createdAt: data.createdAt.toDate(),
    updatedAt: data.updatedAt.toDate(),
  }
}

function mapPendingRequest(
  snapshot: QueryDocumentSnapshot<DocumentData>,
  editionId: string,
  userId?: string,
): CompanyRequest {
  const data = snapshot.data()
  if (
    !hasExactFields(data, REQUEST_FIELDS)
    || typeof data.editionId !== 'string'
    || typeof data.userId !== 'string'
    || typeof data.requestedName !== 'string'
    || typeof data.normalizedRequestedName !== 'string'
    || data.status !== 'PENDING'
    || data.resolutionDecision !== null
    || data.resolvedCompanyId !== null
    || data.resolvedAt !== null
    || data.resolvedByUid !== null
    || !(data.createdAt instanceof Timestamp)
    || !(data.updatedAt instanceof Timestamp)
  ) {
    throw new Error('Company request data is invalid.')
  }
  const contract: CompanyRequestContract = {
    editionId: data.editionId,
    userId: data.userId,
    requestedName: data.requestedName,
    normalizedRequestedName: data.normalizedRequestedName,
    status: 'PENDING',
    resolutionDecision: null,
    resolvedCompanyId: null,
    resolvedAt: null,
    resolvedByUid: null,
  }
  if (
    contract.editionId !== editionId
    || (userId !== undefined && contract.userId !== userId)
    || hasValidationErrors(validateCompanyRequest(contract))
  ) {
    throw new Error('Company request scope is invalid.')
  }
  return {
    id: snapshot.id,
    ...contract,
    createdAt: data.createdAt.toDate(),
    updatedAt: data.updatedAt.toDate(),
  }
}

function validateMembershipResult(value: unknown): EditionMembershipContract {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Join response is invalid.')
  }
  const data = value as Record<string, unknown>
  const fields = ['editionId', 'userId', 'tarangId', 'companyId', 'companyNameSnapshot']
  if (
    Object.keys(data).length !== fields.length
    || !fields.every((field) => field in data)
    || typeof data.editionId !== 'string'
    || typeof data.userId !== 'string'
    || typeof data.tarangId !== 'string'
    || typeof data.companyId !== 'string'
    || typeof data.companyNameSnapshot !== 'string'
  ) {
    throw new Error('Join response is invalid.')
  }
  const result: EditionMembershipContract = {
    editionId: data.editionId,
    userId: data.userId,
    tarangId: data.tarangId,
    companyId: data.companyId,
    companyNameSnapshot: data.companyNameSnapshot,
  }
  if (hasValidationErrors(validateEditionMembership(result))) {
    throw new Error('Join response is invalid.')
  }
  return result
}

function validateRequestActionResult(value: unknown): CompanyRequestActionResult {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Company request response is invalid.')
  }
  const data = value as Record<string, unknown>
  const fields = ['requestId', 'editionId', 'requestedName', 'status']
  if (
    Object.keys(data).length !== fields.length
    || !fields.every((field) => field in data)
    || typeof data.requestId !== 'string'
    || typeof data.editionId !== 'string'
    || typeof data.requestedName !== 'string'
    || (data.status !== 'PENDING' && data.status !== 'WITHDRAWN')
  ) {
    throw new Error('Company request response is invalid.')
  }
  return data as unknown as CompanyRequestActionResult
}

function throwCallableRepositoryError(error: unknown): never {
  if (error instanceof FirebaseError && error.code.startsWith('functions/')) {
    throw new ParticipantRegistrationRepositoryError(error.code.replace(/^functions\//, ''))
  }
  throw error
}

export class FirestoreParticipantRegistrationRepository implements ParticipantRegistrationRepository {
  async listActiveCompanies() {
    const snapshot = await getDocs(query(
      collection(firestore, 'companies'),
      where('status', '==', 'ACTIVE'),
    ))
    return snapshot.docs.map(mapActiveCompany)
  }

  async getPendingCompanyRequest(editionId: string, userId: string) {
    const snapshot = await getDocs(query(
      collection(firestore, 'editions', editionId, 'companyRequests'),
      where('editionId', '==', editionId),
      where('userId', '==', userId),
      where('status', '==', 'PENDING'),
      limit(2),
    ))
    if (snapshot.size > 1) throw new Error('Multiple pending company requests were found.')
    return snapshot.empty ? null : mapPendingRequest(snapshot.docs[0], editionId, userId)
  }

  async joinEdition(editionId: string, companyId: string) {
    try {
      const call = httpsCallable<{ editionId: string; companyId: string }, unknown>(functions, 'joinEdition')
      const response = await call({ editionId, companyId })
      return validateMembershipResult(response.data)
    } catch (error) {
      throwCallableRepositoryError(error)
    }
  }

  async submitCompanyRequest(editionId: string, requestedName: string) {
    try {
      const call = httpsCallable<{ editionId: string; requestedName: string }, unknown>(
        functions,
        'submitCompanyRequest',
      )
      const response = await call({ editionId, requestedName })
      return validateRequestActionResult(response.data)
    } catch (error) {
      throwCallableRepositoryError(error)
    }
  }

  async withdrawCompanyRequest(editionId: string, requestId: string) {
    try {
      const call = httpsCallable<{ editionId: string; requestId: string }, unknown>(
        functions,
        'withdrawCompanyRequest',
      )
      const response = await call({ editionId, requestId })
      return validateRequestActionResult(response.data)
    } catch (error) {
      throwCallableRepositoryError(error)
    }
  }
}

export type AdminCompanyRequestDecision =
  | { decision: 'APPROVE_EXISTING'; companyId: string }
  | { decision: 'APPROVE_NEW' | 'REJECT' }

export class AdminCompanyRequestRepository {
  async listPending(editionId: string): Promise<CompanyRequest[]> {
    const snapshot = await getDocs(query(
      collection(firestore, 'editions', editionId, 'companyRequests'),
      where('editionId', '==', editionId),
      where('status', '==', 'PENDING'),
    ))
    return snapshot.docs.map((item) => mapPendingRequest(item, editionId))
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
  }

  async resolve(editionId: string, requestId: string, decision: AdminCompanyRequestDecision): Promise<void> {
    const call = httpsCallable<{ editionId: string; requestId: string } & AdminCompanyRequestDecision, unknown>(
      functions, 'resolveCompanyRequest',
    )
    await call({ editionId, requestId, ...decision })
  }
}
