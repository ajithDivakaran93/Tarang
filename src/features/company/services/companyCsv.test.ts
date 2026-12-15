import { describe, expect, it } from 'vitest'
import { parseCompanyCsv } from './companyCsv'

describe('company CSV', () => {
  it('handles BOM, CRLF and quoted commas', () => {
    expect(parseCompanyCsv('\uFEFFname,shortName,website\r\n"Example, Inc.",EX,https://example.com\r\n')).toEqual([{ name: 'Example, Inc.', shortName: 'EX', website: 'https://example.com' }])
  })
  it('handles escaped quotes and empty optional fields', () => {
    expect(parseCompanyCsv('name,shortName,website\n"A ""quoted"" company",,')).toEqual([{ name: 'A "quoted" company', shortName: '', website: '' }])
  })
  it('rejects wrong headers and malformed rows', () => {
    for (const csv of ['name,website\nA,', 'name,shortName,website\nA,', 'name,shortName,website\n"A,,', 'name,shortName,website\n"A"x,,']) expect(() => parseCompanyCsv(csv)).toThrow()
  })
})
