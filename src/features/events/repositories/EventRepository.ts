import type { EventMutationResult, FestivalEvent, FestivalEventInput } from '../types/event'

export interface EventRepository {
  listForAdmin(editionId: string): Promise<FestivalEvent[]>
  listPublished(editionId: string): Promise<FestivalEvent[]>
  getForAdmin(editionId: string, eventId: string): Promise<FestivalEvent | null>
  getPublished(editionId: string, eventId: string): Promise<FestivalEvent | null>
  create(editionId: string, input: FestivalEventInput): Promise<EventMutationResult>
  update(editionId: string, eventId: string, input: FestivalEventInput): Promise<EventMutationResult>
  publish(editionId: string, eventId: string): Promise<EventMutationResult>
}
