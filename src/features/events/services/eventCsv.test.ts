import { describe, expect, it } from 'vitest'
import { EVENT_CSV_HEADER, parseEventCsv, serializeEventCsv } from './eventCsv'

const row = ['Sample Solo','sample-solo','Music','INDIVIDUAL','LIVE','','','','1','1','1','','','200.50','','','','','','','']
const csv = (cells: string[]) => EVENT_CSV_HEADER.slice(0, cells.length).join(',') + '\r\n' + cells.map((cell) => '"' + cell.replace(/"/g, '""') + '"').join(',')

describe('event CSV import', () => {
  it('converts INR to paise and leaves optional dates and limits unset', () => {
    const [event] = parseEventCsv(csv(row))
    expect(event.feeAmountPaise).toBe(20050)
    expect(event.capacity).toBeNull()
    expect(event.startsAt).toBeNull()
  })
  it('parses multiline criteria and prizes', () => {
    const input = [...row]; input[19] = 'Technique\nPresentation'; input[20] = '1 | First | 15\n2 | Second | 10'
    expect(parseEventCsv(csv(input))[0].prizes).toHaveLength(2)
    expect(parseEventCsv(csv(input))[0].judgingCriteria).toEqual(['Technique', 'Presentation'])
  })
  it('rejects invalid fees, format, participant count and ambiguous dates', () => {
    for (const [index, value] of [[13,''],[13,'2.001'],[3,'SOLO'],[9,'2'],[14,'2027-01-05'],[20,'1 | First | ']] as const) {
      const input = [...row]; input[index] = value
      expect(() => parseEventCsv(csv(input))).toThrow()
    }
  })
})

describe('event CSV export', () => {
  it('round trips an imported event without changing configuration', () => {
    const events = parseEventCsv(csv(row))
    expect(parseEventCsv(serializeEventCsv(events))).toEqual(events)
  })
  it('rejects formula-like spreadsheet cells', () => {
    const events = parseEventCsv(csv(row))
    expect(() => serializeEventCsv([{ ...events[0], name: '=1+1' }])).toThrow()
  })
})

describe('unbounded group size', () => {
  it('round trips an explicit unlimited group maximum', () => {
    const input = [...row]; input[3] = 'GROUP'; input[8] = '2'; input[9] = 'UNLIMITED'
    const events = parseEventCsv(csv(input))
    expect(events[0].maxParticipants).toBeNull()
    expect(parseEventCsv(serializeEventCsv(events))).toEqual(events)
  })
  it('rejects unlimited individual entries and accidental blank maximums', () => {
    for (const value of ['UNLIMITED', '']) {
      const input = [...row]; input[9] = value
      expect(() => parseEventCsv(csv(input))).toThrow()
    }
  })
})

describe('gender eligibility CSV', () => {
  it('preserves legacy omitted rules and round trips explicit categories', () => {
    expect(parseEventCsv(csv(row))[0].genderEligibility).toBeUndefined()
    for (const category of ['OPEN', 'MEN', 'WOMEN']) {
      const events = parseEventCsv(csv([...row, category]))
      expect(events[0].genderEligibility).toBe(category)
      expect(parseEventCsv(serializeEventCsv(events))).toEqual(events)
    }
  })
  it('rejects unknown eligibility categories', () => {
    expect(() => parseEventCsv(csv([...row, 'UNKNOWN']))).toThrow()
  })
})

describe('supporting model configuration', () => {
  it('round trips one required model for an individual event', () => {
    const events = parseEventCsv(csv([...row, 'OPEN', 'YES']))
    expect(events[0].modelRequired).toBe(true)
    expect(parseEventCsv(serializeEventCsv(events))).toEqual(events)
  })
  it('rejects group model configuration and unknown values', () => {
    const group = [...row, 'OPEN', 'YES']; group[3] = 'GROUP'; group[8] = '2'; group[9] = '2'
    expect(() => parseEventCsv(csv(group))).toThrow()
    expect(() => parseEventCsv(csv([...row, 'OPEN', 'MAYBE']))).toThrow()
  })
})
