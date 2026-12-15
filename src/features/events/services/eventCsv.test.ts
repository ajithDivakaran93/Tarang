import { describe, expect, it } from 'vitest'
import { EVENT_CSV_HEADER, parseEventCsv, serializeEventCsv } from './eventCsv'

const row = ['Sample Solo','sample-solo','Music','INDIVIDUAL','LIVE','','','','1','1','1','','','200.50','','','','','','','']
const csv = (cells: string[]) => EVENT_CSV_HEADER.join(',') + '\r\n' + cells.map((cell) => '"' + cell.replace(/"/g, '""') + '"').join(',')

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
