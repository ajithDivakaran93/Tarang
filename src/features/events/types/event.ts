export const EVENT_TYPES = ['INDIVIDUAL', 'GROUP'] as const
export const EVENT_MODES = ['LIVE', 'SUBMISSION', 'HYBRID'] as const
export const EVENT_STATUSES = ['DRAFT', 'PUBLISHED'] as const

export type EventType = (typeof EVENT_TYPES)[number]
export type EventMode = (typeof EVENT_MODES)[number]
export type EventStatus = (typeof EVENT_STATUSES)[number]

export interface EventPrize {
  position: number
  label: string
  points: number
}

export interface FestivalEventInput {
  name: string
  code: string
  category: string
  type: EventType
  mode: EventMode
  description: string
  rules: string
  eligibility: string
  modelRequired?: boolean
  genderEligibility?: 'OPEN' | 'MEN' | 'WOMEN'
  minParticipants: number
  maxParticipants: number | null
  maxEntriesPerParticipant: number
  maxEntriesPerCompany: number | null
  capacity: number | null
  feeAmountPaise: number
  registrationOpenAt: Date | null
  registrationCloseAt: Date | null
  startsAt: Date | null
  endsAt: Date | null
  venue: string
  judgingCriteria: string[]
  prizes: EventPrize[]
}

export interface FestivalEvent extends FestivalEventInput {
  id: string
  editionId: string
  status: EventStatus
  currency: 'INR'
  publishedAt: Date | null
  createdAt: Date
  updatedAt: Date
}

export interface EventMutationResult {
  editionId: string
  eventId: string
}
