import { EVENT_TYPES, EVENT_MODES, type FestivalEventInput } from '../types/event'
import { validateEventInput } from './eventValidation'

export const EVENT_CSV_HEADER = ['name','code','category','type','mode','description','rules','eligibility','minParticipants','maxParticipants','maxEntriesPerParticipant','maxEntriesPerCompany','capacity','feeRupees','registrationOpenAt','registrationCloseAt','startsAt','endsAt','venue','judgingCriteria','prizes','genderEligibility','modelRequired'] as const

export function parseEventCsv(text: string) {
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
  const header = rows.shift()?.join(',')
  const columnCount = [EVENT_CSV_HEADER.length, EVENT_CSV_HEADER.length - 1, EVENT_CSV_HEADER.length - 2].find((count) => header === EVENT_CSV_HEADER.slice(0, count).join(','))
  if (!columnCount) throw new Error('Use the exact downloaded CSV template header.')
  if (!rows.length || rows.length > 500) throw new Error('Upload 1–500 event rows.')
  return rows.map((cells, index) => {
    try {
      if (cells.length !== columnCount) throw new Error('Incorrect number of columns.')
      const get = (key: typeof EVENT_CSV_HEADER[number]) => (cells[EVENT_CSV_HEADER.indexOf(key)] ?? '').trim()
      const integer = (key: typeof EVENT_CSV_HEADER[number]) => {
        const value = get(key)
        if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) throw new Error(key + ' must be a whole number.')
        return Number(value)
      }
      const optionalInteger = (key: typeof EVENT_CSV_HEADER[number]) => get(key) === '' ? null : integer(key)
      const date = (key: typeof EVENT_CSV_HEADER[number]) => {
        const value = get(key)
        if (!value) return null
        if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) throw new Error(key + ' must be UTC ISO format (YYYY-MM-DDTHH:mm:ss.sssZ).')
        const parsed = new Date(value)
        if (!Number.isFinite(parsed.getTime()) || parsed.toISOString() !== value) throw new Error('Invalid ' + key)
        return parsed
      }
      const type = get('type') as FestivalEventInput['type'], mode = get('mode') as FestivalEventInput['mode']
      if (!EVENT_TYPES.includes(type) || !EVENT_MODES.includes(mode)) throw new Error('Invalid entry type or mode.')
      const fee = get('feeRupees')
      if (!/^\d+(?:\.\d{1,2})?$/.test(fee)) throw new Error('Fee is required in INR with at most two decimals; use 0 for free.')
      const [whole, fractional = ''] = fee.split('.')
      const prizes = get('prizes').split('\n').map((line) => line.trim()).filter(Boolean).map((line) => {
        const parts = line.split('|').map((part) => part.trim())
        if (parts.length !== 3 || !/^\d+$/.test(parts[0]) || !/^\d+$/.test(parts[2])) throw new Error('Prizes must be position | label | points, one per line.')
        return { position: Number(parts[0]), label: parts[1], points: Number(parts[2]) }
      })
      const model = get('modelRequired')
      if (model && model !== 'YES' && model !== 'NO') throw new Error('modelRequired must be YES or NO.')
      const event: FestivalEventInput = {
        ...(model ? { modelRequired: model === 'YES' } : {}),
        ...(get('genderEligibility') ? { genderEligibility: get('genderEligibility') as FestivalEventInput['genderEligibility'] } : {}),
        name: get('name'), code: get('code'), category: get('category'), type, mode, description: get('description'), rules: get('rules'), eligibility: get('eligibility'),
        minParticipants: integer('minParticipants'), maxParticipants: get('maxParticipants') === 'UNLIMITED' ? null : integer('maxParticipants'), maxEntriesPerParticipant: integer('maxEntriesPerParticipant'),
        maxEntriesPerCompany: optionalInteger('maxEntriesPerCompany'), capacity: optionalInteger('capacity'), feeAmountPaise: Number(whole) * 100 + Number(fractional.padEnd(2, '0')),
        registrationOpenAt: date('registrationOpenAt'), registrationCloseAt: date('registrationCloseAt'), startsAt: date('startsAt'), endsAt: date('endsAt'),
        venue: get('venue'), judgingCriteria: get('judgingCriteria').split('\n').map((line) => line.trim()).filter(Boolean), prizes,
      }
      const errors = validateEventInput(event)
      if (Object.keys(errors).length) throw new Error(Object.values(errors).join(' '))
      return event
    } catch (error) { throw new Error('Data row ' + (index + 1) + ': ' + (error instanceof Error ? error.message : 'Invalid event.')) }
  })
}

export function serializeEventCsv(events: FestivalEventInput[]) {
  const quote = (value: string) => {
    if (/^[=+@\-\t\r]/.test(value)) throw new Error('A field begins with a spreadsheet formula character. Review it before export.')
    return '"' + value.replace(/"/g, '""') + '"'
  }
  const lines = events.map((event) => EVENT_CSV_HEADER.map((key) => {
    if (key === 'feeRupees') return quote((event.feeAmountPaise / 100).toFixed(2))
    if (key === 'judgingCriteria') return quote(event.judgingCriteria.join('\n'))
    if (key === 'prizes') return quote(event.prizes.map((p) => p.position + ' | ' + p.label + ' | ' + p.points).join('\n'))
    if (key === 'maxParticipants' && event.maxParticipants === null) return quote('UNLIMITED')
    if (key === 'modelRequired') return quote(event.modelRequired === undefined ? '' : event.modelRequired ? 'YES' : 'NO')
    const value = event[key]
    return quote(value instanceof Date ? value.toISOString() : String(value ?? ''))
  }).join(','))
  return '\uFEFF' + [EVENT_CSV_HEADER.join(','), ...lines].join('\r\n')
}
