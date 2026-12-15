import type { FestivalEventInput } from '../types/event'

export type EventValidationErrors = Partial<Record<keyof FestivalEventInput | 'prizes', string>>

const CODE_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

function positiveInteger(value: number) {
  return Number.isInteger(value) && value > 0
}

function optionalPositiveInteger(value: number | null) {
  return value === null || positiveInteger(value)
}

export function validateEventInput(input: FestivalEventInput, forPublication = false) {
  const errors: EventValidationErrors = {}
  const name = input.name.trim()
  const code = input.code.trim()
  const category = input.category.trim()
  if (!name) errors.name = 'Event name is required.'
  else if (name.length > 120) errors.name = 'Event name must be 120 characters or fewer.'
  if (!code) errors.code = 'A stable event code is required.'
  else if (code.length > 50 || !CODE_PATTERN.test(code)) errors.code = 'Use lowercase letters, numbers and single hyphens.'
  if (!category) errors.category = 'Category is required.'
  else if (category.length > 80) errors.category = 'Category must be 80 characters or fewer.'
  if (input.description.trim().length > 2_000) errors.description = 'Description must be 2,000 characters or fewer.'
  if (input.rules.trim().length > 5_000) errors.rules = 'Rules must be 5,000 characters or fewer.'
  if (input.eligibility.trim().length > 1_000) errors.eligibility = 'Eligibility must be 1,000 characters or fewer.'
  if (input.venue.trim().length > 160) errors.venue = 'Venue must be 160 characters or fewer.'

  if (input.genderEligibility !== undefined && !['OPEN', 'MEN', 'WOMEN'].includes(input.genderEligibility)) errors.genderEligibility = 'Invalid gender eligibility.'
  if (input.modelRequired !== undefined && (typeof input.modelRequired !== 'boolean' || (input.modelRequired && input.type !== 'INDIVIDUAL'))) errors.modelRequired = 'A supporting model is supported only for individual events.'
  if (!positiveInteger(input.minParticipants)) errors.minParticipants = 'Minimum participants must be a positive whole number.'
  if (input.maxParticipants !== null && (!positiveInteger(input.maxParticipants) || input.maxParticipants < input.minParticipants)) errors.maxParticipants = 'Maximum participants must be at least the minimum.'
  if (input.type === 'INDIVIDUAL' && (input.minParticipants !== 1 || input.maxParticipants !== 1)) errors.maxParticipants = 'Individual events must have exactly one participant per entry.'
  if (input.type === 'GROUP' && input.minParticipants < 2) errors.minParticipants = 'Group events must require at least two participants.'
  if (!positiveInteger(input.maxEntriesPerParticipant)) errors.maxEntriesPerParticipant = 'Participant entry limit must be a positive whole number.'
  if (!optionalPositiveInteger(input.maxEntriesPerCompany)) errors.maxEntriesPerCompany = 'Company limit must be a positive whole number or blank.'
  if (!optionalPositiveInteger(input.capacity)) errors.capacity = 'Capacity must be a positive whole number or blank.'
  if (!Number.isInteger(input.feeAmountPaise) || input.feeAmountPaise < 0 || input.feeAmountPaise > 10_000_000) errors.feeAmountPaise = 'Fee must be a valid non-negative amount.'

  if (input.registrationOpenAt && input.registrationCloseAt && input.registrationOpenAt > input.registrationCloseAt) errors.registrationCloseAt = 'Registration must close after it opens.'
  if (input.startsAt && input.endsAt && input.startsAt > input.endsAt) errors.endsAt = 'Event end must be after its start.'
  if (input.judgingCriteria.length > 20 || input.judgingCriteria.some((item) => !item.trim() || item.trim().length > 200)) errors.judgingCriteria = 'Use 1–20 criteria, each 200 characters or fewer.'
  const positions = new Set<number>()
  if (input.prizes.length > 20 || input.prizes.some((prize) => {
    const invalid = !positiveInteger(prize.position) || positions.has(prize.position) || !prize.label.trim() || prize.label.trim().length > 80 || !Number.isInteger(prize.points) || prize.points < 0
    positions.add(prize.position)
    return invalid
  })) errors.prizes = 'Prize positions must be unique positive numbers with a label and non-negative points.'

  if (forPublication) {
    if (!input.description.trim()) errors.description = 'Description is required before publication.'
    if (!input.rules.trim()) errors.rules = 'Rules are required before publication.'
    if (!input.eligibility.trim()) errors.eligibility = 'Eligibility is required before publication.'
    if (!input.registrationOpenAt) errors.registrationOpenAt = 'Registration opening is required before publication.'
    if (!input.registrationCloseAt) errors.registrationCloseAt = 'Registration closing is required before publication.'
    if (!input.startsAt) errors.startsAt = 'Event start is required before publication.'
    if (!input.endsAt) errors.endsAt = 'Event end is required before publication.'
    if (input.mode !== 'SUBMISSION' && !input.venue.trim()) errors.venue = 'Venue is required for live and hybrid events.'
    if (input.judgingCriteria.length === 0) errors.judgingCriteria = 'At least one judging criterion is required before publication.'
    if (input.prizes.length === 0) errors.prizes = 'At least one prize position is required before publication.'
  }
  return errors
}

export function hasEventValidationErrors(errors: EventValidationErrors) {
  return Object.keys(errors).length > 0
}
