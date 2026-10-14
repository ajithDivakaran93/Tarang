import { createHash } from 'node:crypto'
import {
  FieldValue,
  Timestamp,
  type DocumentData,
  type DocumentReference,
  type DocumentSnapshot,
  type Firestore,
  type Query,
  type QuerySnapshot,
  type Transaction,
} from 'firebase-admin/firestore'
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import {
  hasCompanyValidationErrors,
  normalizeCompanyName,
  validateCompanyInput,
} from '../../src/features/company/services/companyValidation'
import type { CompanyInput, CompanyStatus } from '../../src/features/company/types/company'
import { validateFirebaseIdentifier } from '../../src/features/membership/services/membershipValidation'
import {
  hasExactFields,
  isRecord,
  parseCanonicalCompany,
  requireAdminUid,
  throwSanitizedCallableError,
} from './backendValidation'

export interface CanonicalCompanyInput {
  name: string
  normalizedName: string
  shortName: string | null
  website: string | null
}

export interface CompanyNameReservationRecord {
  normalizedName: string
  companyId: string
  createdAt: Timestamp
  updatedAt: Timestamp
}

interface CompanyMutationResult {
  companyId: string
}

function invalidArgument(message: string): never {
  throw new HttpsError('invalid-argument', message)
}

function requireExactInputFields(data: Record<string, unknown>, fields: readonly string[]) {
  const keys = Object.keys(data)
  if (keys.length !== fields.length || !fields.every((field) => field in data)) {
    invalidArgument(`Request data must contain only ${fields.join(', ')}.`)
  }
}

export function parseCanonicalCompanyInput(input: CompanyInput): CanonicalCompanyInput {
  const errors = validateCompanyInput(input)
  if (hasCompanyValidationErrors(errors)) {
    throw new HttpsError('invalid-argument', 'Company details are invalid.')
  }
  const name = input.name.trim()
  return {
    name,
    normalizedName: normalizeCompanyName(name),
    shortName: input.shortName.trim() || null,
    website: input.website.trim() || null,
  }
}

function parseCompanyInput(data: Record<string, unknown>) {
  if (
    typeof data.name !== 'string'
    || typeof data.shortName !== 'string'
    || typeof data.website !== 'string'
  ) {
    invalidArgument('Company name, short name and website must be strings.')
  }
  return parseCanonicalCompanyInput({
    name: data.name,
    shortName: data.shortName,
    website: data.website,
  })
}

export function companyNameReservationId(normalizedName: string) {
  return createHash('sha256').update(normalizedName, 'utf8').digest('hex')
}

export function companyNameReservationRef(database: Firestore, normalizedName: string) {
  return database.doc(`companyNameReservations/${companyNameReservationId(normalizedName)}`)
}

export function companyNameMatchesQuery(database: Firestore, normalizedName: string): Query {
  return database.collection('companies')
    .where('normalizedName', '==', normalizedName)
    .limit(2)
}

export function parseCompanyNameReservation(
  snapshot: DocumentSnapshot,
  normalizedName: string,
): CompanyNameReservationRecord | null {
  if (!snapshot.exists) return null
  const data = snapshot.data() as DocumentData
  if (
    !hasExactFields(data, ['normalizedName', 'companyId', 'createdAt', 'updatedAt'])
    || data.normalizedName !== normalizedName
    || typeof data.companyId !== 'string'
    || validateFirebaseIdentifier(data.companyId, 'Company ID') !== null
    || !(data.createdAt instanceof Timestamp)
    || !(data.updatedAt instanceof Timestamp)
  ) {
    throw new HttpsError('failed-precondition', 'Company name reservation is invalid.')
  }
  return {
    normalizedName,
    companyId: data.companyId,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  }
}

export function requireCompanyNameAvailable(
  reservationSnapshot: DocumentSnapshot,
  matchesSnapshot: QuerySnapshot,
  normalizedName: string,
) {
  const reservation = parseCompanyNameReservation(reservationSnapshot, normalizedName)
  if (reservation || !matchesSnapshot.empty) {
    throw new HttpsError(
      'already-exists',
      'A Company Master record already uses this normalized name.',
    )
  }
}

export function requireCompanyNameOwnedBy(
  reservationSnapshot: DocumentSnapshot,
  matchesSnapshot: QuerySnapshot,
  normalizedName: string,
  companyId: string,
) {
  const reservation = parseCompanyNameReservation(reservationSnapshot, normalizedName)
  if (matchesSnapshot.size !== 1 || matchesSnapshot.docs[0].id !== companyId) {
    throw new HttpsError(
      'failed-precondition',
      'Legacy Company Master name ownership is ambiguous and requires migration.',
    )
  }
  const company = parseCanonicalCompany(matchesSnapshot.docs[0], companyId)
  if (company.normalizedName !== normalizedName) {
    throw new HttpsError('failed-precondition', 'Company name ownership is inconsistent.')
  }
  if (reservation && reservation.companyId !== companyId) {
    throw new HttpsError('failed-precondition', 'Company name reservation has another owner.')
  }
  return reservation
}

export function writeCompanyNameReservation(
  transaction: Transaction,
  reference: DocumentReference,
  normalizedName: string,
  companyId: string,
  existing: CompanyNameReservationRecord | null,
) {
  transaction.set(reference, {
    normalizedName,
    companyId,
    createdAt: existing?.createdAt ?? FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  })
}

export function newCompanyDocument(
  companyId: string,
  input: CanonicalCompanyInput,
) {
  return {
    id: companyId,
    name: input.name,
    normalizedName: input.normalizedName,
    shortName: input.shortName,
    status: 'ACTIVE' as const,
    website: input.website,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  }
}

function parseCreateInput(data: unknown) {
  if (!isRecord(data)) invalidArgument('Company details are required.')
  requireExactInputFields(data, ['name', 'shortName', 'website'])
  return parseCompanyInput(data)
}

function parseUpdateInput(data: unknown) {
  if (!isRecord(data)) invalidArgument('Company details are required.')
  requireExactInputFields(data, ['companyId', 'name', 'shortName', 'website'])
  if (typeof data.companyId !== 'string') invalidArgument('Company ID is required.')
  const idError = validateFirebaseIdentifier(data.companyId, 'Company ID')
  if (idError) invalidArgument(idError)
  return { companyId: data.companyId, company: parseCompanyInput(data) }
}

function parseStatusInput(data: unknown): { companyId: string; status: CompanyStatus } {
  if (!isRecord(data)) invalidArgument('Company ID and status are required.')
  requireExactInputFields(data, ['companyId', 'status'])
  if (typeof data.companyId !== 'string') invalidArgument('Company ID is required.')
  const idError = validateFirebaseIdentifier(data.companyId, 'Company ID')
  if (idError) invalidArgument(idError)
  if (data.status !== 'ACTIVE' && data.status !== 'INACTIVE') {
    invalidArgument('Company status is invalid.')
  }
  return { companyId: data.companyId, status: data.status }
}

export function createCompanyMasterHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>): Promise<CompanyMutationResult> => {
    requireAdminUid(request)
    const input = parseCreateInput(request.data)
    const companyRef = database.collection('companies').doc()
    const reservationRef = companyNameReservationRef(database, input.normalizedName)
    const matchesQuery = companyNameMatchesQuery(database, input.normalizedName)
    try {
      return await database.runTransaction(async (transaction) => {
        const [reservationSnapshot, matchesSnapshot] = await Promise.all([
          transaction.get(reservationRef),
          transaction.get(matchesQuery),
        ])
        requireCompanyNameAvailable(reservationSnapshot, matchesSnapshot, input.normalizedName)

        transaction.create(companyRef, newCompanyDocument(companyRef.id, input))
        transaction.create(reservationRef, {
          normalizedName: input.normalizedName,
          companyId: companyRef.id,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        })
        return { companyId: companyRef.id }
      })
    } catch (error) {
      throwSanitizedCallableError(error, 'Unable to create the Company Master record.')
    }
  }
}

export function updateCompanyMasterHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>): Promise<CompanyMutationResult> => {
    requireAdminUid(request)
    const input = parseUpdateInput(request.data)
    const companyRef = database.doc(`companies/${input.companyId}`)
    try {
      return await database.runTransaction(async (transaction) => {
        const companySnapshot = await transaction.get(companyRef)
        const existingCompany = parseCanonicalCompany(companySnapshot, input.companyId)
        const oldName = existingCompany.normalizedName
        const oldReservationRef = companyNameReservationRef(database, oldName)
        const oldMatchesQuery = companyNameMatchesQuery(database, oldName)
        const targetReservationRef = companyNameReservationRef(database, input.company.normalizedName)
        const targetMatchesQuery = companyNameMatchesQuery(database, input.company.normalizedName)

        const [oldReservationSnapshot, oldMatchesSnapshot] = await Promise.all([
          transaction.get(oldReservationRef),
          transaction.get(oldMatchesQuery),
        ])
        const oldReservation = requireCompanyNameOwnedBy(
          oldReservationSnapshot,
          oldMatchesSnapshot,
          oldName,
          input.companyId,
        )

        let targetReservation = oldReservation
        if (input.company.normalizedName !== oldName) {
          const [targetReservationSnapshot, targetMatchesSnapshot] = await Promise.all([
            transaction.get(targetReservationRef),
            transaction.get(targetMatchesQuery),
          ])
          requireCompanyNameAvailable(
            targetReservationSnapshot,
            targetMatchesSnapshot,
            input.company.normalizedName,
          )
          targetReservation = null
        }

        transaction.update(companyRef, {
          name: input.company.name,
          normalizedName: input.company.normalizedName,
          shortName: input.company.shortName,
          website: input.company.website,
          updatedAt: FieldValue.serverTimestamp(),
        })
        writeCompanyNameReservation(
          transaction,
          targetReservationRef,
          input.company.normalizedName,
          input.companyId,
          targetReservation,
        )
        if (input.company.normalizedName !== oldName && oldReservation) {
          transaction.delete(oldReservationRef)
        }
        return { companyId: input.companyId }
      })
    } catch (error) {
      throwSanitizedCallableError(error, 'Unable to update the Company Master record.')
    }
  }
}

export function setCompanyMasterStatusHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>): Promise<CompanyMutationResult> => {
    requireAdminUid(request)
    const input = parseStatusInput(request.data)
    const companyRef = database.doc(`companies/${input.companyId}`)
    try {
      return await database.runTransaction(async (transaction) => {
        const companySnapshot = await transaction.get(companyRef)
        const company = parseCanonicalCompany(companySnapshot, input.companyId)
        const reservationRef = companyNameReservationRef(database, company.normalizedName)
        const matchesQuery = companyNameMatchesQuery(database, company.normalizedName)
        const [reservationSnapshot, matchesSnapshot] = await Promise.all([
          transaction.get(reservationRef),
          transaction.get(matchesQuery),
        ])
        const reservation = requireCompanyNameOwnedBy(
          reservationSnapshot,
          matchesSnapshot,
          company.normalizedName,
          input.companyId,
        )

        transaction.update(companyRef, {
          status: input.status,
          updatedAt: FieldValue.serverTimestamp(),
        })
        writeCompanyNameReservation(
          transaction,
          reservationRef,
          company.normalizedName,
          input.companyId,
          reservation,
        )
        return { companyId: input.companyId }
      })
    } catch (error) {
      throwSanitizedCallableError(error, 'Unable to update Company Master status.')
    }
  }
}
