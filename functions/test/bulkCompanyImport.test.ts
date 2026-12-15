import { describe, expect, it } from 'vitest'
import { parseBulkCompanyInput } from '../src/bulkCompanyImport'

describe('bulk company request validation', () => {
  const row = { name: 'Example Technologies', shortName: '', website: '' }
  it('accepts bounded rows', () => expect(parseBulkCompanyInput({ rows: [row] })).toEqual([row]))
  it('rejects empty, oversized, malformed and unexpected input', () => {
    for (const input of [{ rows: [] }, { rows: Array(51).fill(row) }, { rows: [{ ...row, status: 'ACTIVE' }] }, { rows: [{ ...row, name: 123 }] }, { rows: [row], admin: true }]) {
      expect(() => parseBulkCompanyInput(input)).toThrow()
    }
  })
})
