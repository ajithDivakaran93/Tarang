import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import type { Firestore } from 'firebase-admin/firestore'
import { hasExactFields, isRecord, requireAdminUid } from './backendValidation'
import { companyNameMatchesQuery, companyNameReservationRef, parseCanonicalCompanyInput, createCompanyMasterHandler, requireCompanyNameOwnedBy } from './companyMaster'

export const MAX_IMPORT_ROWS = 50

export function parseBulkCompanyInput(data: unknown) {
  if (!isRecord(data) || !hasExactFields(data, ['rows']) || !Array.isArray(data.rows) || data.rows.length < 1 || data.rows.length > MAX_IMPORT_ROWS) {
    throw new HttpsError('invalid-argument', 'Provide 1–50 company rows per request.')
  }
  return data.rows.map((row: unknown) => {
    if (!isRecord(row) || !hasExactFields(row, ['name', 'shortName', 'website']) || typeof row.name !== 'string' || typeof row.shortName !== 'string' || typeof row.website !== 'string') {
      throw new HttpsError('invalid-argument', 'Every row must contain name, shortName and website strings.')
    }
    return { name: row.name, shortName: row.shortName, website: row.website }
  })
}

export function createBulkCompanyHandler(database: Firestore, preview: boolean) {
  const create = createCompanyMasterHandler(database)
  return async (request: CallableRequest<unknown>) => {
    requireAdminUid(request)
    const rows = parseBulkCompanyInput(request.data)
    const seen = new Set<string>()
    const results = []
    for (const [index, row] of rows.entries()) {
      try {
        const canonical = parseCanonicalCompanyInput(row)
        if (seen.has(canonical.normalizedName)) {
          results.push({ index, status: 'DUPLICATE' as const, message: 'Repeated name in this batch.' })
          continue
        }
        seen.add(canonical.normalizedName)
        const existing = await database.runTransaction(async (transaction) => {
          const [reservation, matches] = await Promise.all([
            transaction.get(companyNameReservationRef(database, canonical.normalizedName)),
            transaction.get(companyNameMatchesQuery(database, canonical.normalizedName)),
          ])
          if (matches.empty && !reservation.exists) return false
          if (matches.size !== 1) throw new HttpsError('failed-precondition', 'Existing name ownership requires review.')
          requireCompanyNameOwnedBy(reservation, matches, canonical.normalizedName, matches.docs[0].id)
          return true
        })
        if (existing) {
          results.push({ index, status: 'EXISTS' as const, message: 'Existing company preserved.' })
        } else if (preview) {
          results.push({ index, status: 'READY' as const, message: 'Available for import.' })
        } else {
          try {
            await create({ ...request, data: row })
            results.push({ index, status: 'CREATED' as const, message: 'Company created.' })
          } catch (error) {
            if (error instanceof HttpsError && error.code === 'already-exists') {
              results.push({ index, status: 'EXISTS' as const, message: 'Name claimed during import; no overwrite.' })
            } else throw error
          }
        }
      } catch (error) {
        results.push({ index, status: 'FAILED' as const, message: error instanceof HttpsError ? error.message : 'Unable to process row.' })
      }
    }
    return { results }
  }
}
