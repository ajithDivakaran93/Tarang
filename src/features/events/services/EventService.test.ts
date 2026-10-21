import { describe, expect, it, vi } from 'vitest'
import type { EventRepository } from '../repositories/EventRepository'
import type { FestivalEventInput } from '../types/event'
import { EventService, EventValidationError } from './EventService'

const input: FestivalEventInput = {
  name: 'Solo Music', code: 'solo-music', category: 'Music', type: 'INDIVIDUAL', mode: 'LIVE', description: '', rules: '', eligibility: '',
  minParticipants: 1, maxParticipants: 1, maxEntriesPerParticipant: 1, maxEntriesPerCompany: null, capacity: null, feeAmountPaise: 0,
  registrationOpenAt: null, registrationCloseAt: null, startsAt: null, endsAt: null, venue: '', judgingCriteria: [], prizes: [],
}

function repository(): EventRepository {
  return {
    listForAdmin: vi.fn(async () => []), listPublished: vi.fn(async () => []), getForAdmin: vi.fn(async () => null), getPublished: vi.fn(async () => null),
    create: vi.fn(async () => ({ editionId: 'edition-a', eventId: 'event-a' })), update: vi.fn(async () => ({ editionId: 'edition-a', eventId: 'event-a' })),
    publish: vi.fn(async () => ({ editionId: 'edition-a', eventId: 'event-a' })),
  }
}

describe('EventService', () => {
  it('validates drafts before invoking the repository', async () => {
    const repo = repository(); const service = new EventService(repo)
    await service.create('edition-a', input)
    expect(repo.create).toHaveBeenCalledWith('edition-a', input)
  })

  it('rejects malformed identifiers and event inputs', async () => {
    const service = new EventService(repository())
    await expect(service.create('bad/id', input)).rejects.toThrow()
    await expect(service.create('edition-a', { ...input, name: '' })).rejects.toBeInstanceOf(EventValidationError)
  })
})
