import type { CompanyInput } from '../types/company'

export const MAX_CSV_ROWS = 5000

// RFC 4180-style quoted fields, escaped quotes, CRLF and embedded newlines.
export function parseCompanyCsv(text: string): CompanyInput[] {
  const rows: string[][] = []
  let row: string[] = [], field = '', quoted = false, closed = false
  const pushField = () => { row.push(field); field = ''; closed = false }
  const pushRow = () => { pushField(); if (row.some((cell) => cell.trim())) rows.push(row); row = [] }
  const source = text.replace(/^\uFEFF/, '')
  for (let i = 0; i < source.length; i++) {
    const ch = source[i]
    if (quoted) {
      if (ch === '"' && source[i + 1] === '"') { field += '"'; i++ }
      else if (ch === '"') { quoted = false; closed = true }
      else field += ch
    } else if (ch === ',') pushField()
    else if (ch === '\r' || ch === '\n') { if (ch === '\r' && source[i + 1] === '\n') i++; pushRow() }
    else if (ch === '"' && field === '' && !closed) quoted = true
    else if (closed || ch === '"') throw new Error('Malformed CSV quotation.')
    else field += ch
  }
  if (quoted) throw new Error('Unclosed quoted CSV field.')
  if (field || row.length || closed) pushRow()
  const header = rows.shift()?.map((value) => value.trim())
  if (!header || header.join(',') !== 'name,shortName,website') throw new Error('CSV header must be name,shortName,website.')
  if (!rows.length || rows.length > MAX_CSV_ROWS) throw new Error('Upload 1–5,000 company rows.')
  return rows.map((cells, index) => {
    if (cells.length !== 3) throw new Error('CSV data row ' + (index + 1) + ' must contain three fields.')
    return { name: cells[0].trim(), shortName: cells[1].trim(), website: cells[2].trim() }
  })
}

export function serializeCompanyCsv(rows: CompanyInput[]) {
  const safe = (value: string) => '"' + (/^[=+@\-\t\r]/.test(value) ? "'" + value : value).replace(/"/g, '""') + '"'
  return ['name,shortName,website', ...rows.map((row) => [row.name, row.shortName, row.website].map(safe).join(','))].join('\r\n')
}
