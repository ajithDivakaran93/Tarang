import { validateFirebaseIdentifier } from '@/features/membership/services/membershipValidation'
import type { EventRepository } from '../repositories/EventRepository'
import type { FestivalEventInput } from '../types/event'
import { hasEventValidationErrors, validateEventInput, type EventValidationErrors } from './eventValidation'

export class EventValidationError extends Error {
  constructor(public readonly fields: EventValidationErrors) {
    super('Review the highlighted event fields.')
  }
}

function requireIdentifier(value: string, label: string) {
  const error = validateFirebaseIdentifier(value, label)
  if (error) throw new Error(error)
}

export class EventService {
  constructor(private readonly repository: EventRepository) {}

  listForAdmin(editionId: string) { requireIdentifier(editionId, 'Edition ID'); return this.repository.listForAdmin(editionId) }
  listPublished(editionId: string) { requireIdentifier(editionId, 'Edition ID'); return this.repository.listPublished(editionId) }
  getForAdmin(editionId: string, eventId: string) { requireIdentifier(editionId, 'Edition ID'); requireIdentifier(eventId, 'Event ID'); return this.repository.getForAdmin(editionId, eventId) }
  getPublished(editionId: string, eventId: string) { requireIdentifier(editionId, 'Edition ID'); requireIdentifier(eventId, 'Event ID'); return this.repository.getPublished(editionId, eventId) }

  async create(editionId: string, input: FestivalEventInput) {
    requireIdentifier(editionId, 'Edition ID')
    const errors = validateEventInput(input)
    if (hasEventValidationErrors(errors)) throw new EventValidationError(errors)
    return this.repository.create(editionId, input)
  }

  async update(editionId: string, eventId: string, input: FestivalEventInput) {
    requireIdentifier(editionId, 'Edition ID'); requireIdentifier(eventId, 'Event ID')
    const errors = validateEventInput(input)
    if (hasEventValidationErrors(errors)) throw new EventValidationError(errors)
    return this.repository.update(editionId, eventId, input)
  }

  publish(editionId: string, eventId: string) {
    requireIdentifier(editionId, 'Edition ID'); requireIdentifier(eventId, 'Event ID')
    return this.repository.publish(editionId, eventId)
  }
}
