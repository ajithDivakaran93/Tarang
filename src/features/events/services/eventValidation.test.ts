import { describe, expect, it } from 'vitest'
import type { FestivalEventInput } from '../types/event'
import { hasEventValidationErrors, validateEventInput, validateEventExecution } from './eventValidation'

function validInput(overrides: Partial<FestivalEventInput> = {}): FestivalEventInput {
  return {
    name: 'Classical Group Dance', code: 'classical-group-dance', category: 'Dance', type: 'GROUP', mode: 'LIVE',
    description: 'A live cultural performance.', rules: 'Follow the published time limit.', eligibility: 'Open to edition participants.',
    minParticipants: 4, maxParticipants: 12, maxEntriesPerParticipant: 1, maxEntriesPerCompany: 2, capacity: 30,
    feeAmountPaise: 150000, registrationOpenAt: new Date('2027-01-01T03:30:00Z'), registrationCloseAt: new Date('2027-01-20T12:30:00Z'),
    startsAt: new Date('2027-02-01T04:30:00Z'), endsAt: new Date('2027-02-01T06:30:00Z'), venue: 'Main stage',
    judgingCriteria: ['Technique', 'Presentation'], prizes: [{ position: 1, label: 'First', points: 10 }], ...overrides,
  }
}

describe('eventValidation', () => {
  it('accepts a complete publishable group event', () => {
    expect(hasEventValidationErrors(validateEventInput(validInput(), true))).toBe(false)
  })

  it('enforces individual and group participant limits', () => {
    expect(validateEventInput(validInput({ type: 'INDIVIDUAL', minParticipants: 1, maxParticipants: 2 })).maxParticipants).toMatch(/exactly one/)
    expect(validateEventInput(validInput({ minParticipants: 1 })).minParticipants).toMatch(/at least two/)
  })

  it('rejects invalid windows, fees and duplicate prize positions', () => {
    const errors = validateEventInput(validInput({
      registrationOpenAt: new Date('2027-02-01'), registrationCloseAt: new Date('2027-01-01'), feeAmountPaise: -1,
      prizes: [{ position: 1, label: 'First', points: 10 }, { position: 1, label: 'Joint', points: 10 }],
    }))
    expect(errors.registrationCloseAt).toBeTruthy()
    expect(errors.feeAmountPaise).toBeTruthy()
    expect(errors.prizes).toBeTruthy()
  })

  it('allows registration-ready publication without operational detail', () => {
    const input = validInput({ description: '', rules: '', eligibility: '', registrationOpenAt: null, registrationCloseAt: null, startsAt: null, endsAt: null, venue: '', judgingCriteria: [], prizes: [] })
    expect(hasEventValidationErrors(validateEventInput(input))).toBe(false)
    expect(hasEventValidationErrors(validateEventInput(input, true))).toBe(false)
    expect(validateEventExecution(input).startsAt).toBeTruthy()
    expect(validateEventExecution(input).judgingCriteria).toBeTruthy()
    expect(validateEventInput({ ...input, feeAmountPaise: -1 }, true).feeAmountPaise).toBeTruthy()
  })
})
