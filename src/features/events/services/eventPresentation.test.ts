import { describe, expect, it } from 'vitest'
import { DEFAULT_EDITION_FEATURE_FLAGS, type Edition } from '@/features/editions/types/edition'
import type { FestivalEvent } from '../types/event'
import { canEnterEventRegistration, eventRegistrationMessage } from './eventPresentation'

const edition = { id: 'edition-a', isPublic: true, status: 'REGISTRATION_OPEN', featureFlags: DEFAULT_EDITION_FEATURE_FLAGS } as Edition
const event = { editionId: 'edition-a', status: 'PUBLISHED', registrationOpenAt: new Date('2027-01-01'), registrationCloseAt: new Date('2027-01-31') } as FestivalEvent

describe('event registration presentation', () => {
  it('requires the edition lifecycle and event window', () => {
    expect(canEnterEventRegistration(edition, event, new Date('2027-01-15'))).toBe(true)
    expect(canEnterEventRegistration({ ...edition, status: 'DRAFT' }, event, new Date('2027-01-15'))).toBe(false)
    expect(eventRegistrationMessage(edition, event, new Date('2027-02-01'))).toBe('Event registration has closed')
  })
})

it('inherits edition dates and never extends beyond them', () => {
  const limited = { ...edition, registrationOpenAt: new Date('2027-01-10'), registrationCloseAt: new Date('2027-01-20') }
  const undated = { ...event, registrationOpenAt: null, registrationCloseAt: null }
  expect(canEnterEventRegistration(limited, undated, new Date('2027-01-15'))).toBe(true)
  expect(canEnterEventRegistration(limited, undated, new Date('2027-01-05'))).toBe(false)
  expect(canEnterEventRegistration(limited, event, new Date('2027-01-25'))).toBe(false)
})
