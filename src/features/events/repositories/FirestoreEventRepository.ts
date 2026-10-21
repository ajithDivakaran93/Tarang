import { collection, doc, getDoc, getDocs, query, Timestamp, where, type DocumentData } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { FirebaseError } from 'firebase/app'
import { firestore, functions } from '@/lib/firebase/client'
import type { EventRepository } from './EventRepository'
import type { EventMutationResult, FestivalEvent, FestivalEventInput } from '../types/event'
import { hasEventValidationErrors, validateEventInput } from '../services/eventValidation'

interface CallableEventInput extends Omit<FestivalEventInput, 'registrationOpenAt' | 'registrationCloseAt' | 'startsAt' | 'endsAt'> {
  registrationOpenAt: string | null
  registrationCloseAt: string | null
  startsAt: string | null
  endsAt: string | null
}

function date(value: unknown) {
  return value instanceof Timestamp ? value.toDate() : null
}

function mapEvent(data: DocumentData, editionId: string, eventId: string): FestivalEvent {
  if (data.id !== eventId || data.editionId !== editionId) throw new Error('Event data is invalid.')
  const event = {
    ...data,
    registrationOpenAt: date(data.registrationOpenAt), registrationCloseAt: date(data.registrationCloseAt),
    startsAt: date(data.startsAt), endsAt: date(data.endsAt), publishedAt: date(data.publishedAt),
    createdAt: date(data.createdAt), updatedAt: date(data.updatedAt),
  } as FestivalEvent
  if (
    !event.createdAt || !event.updatedAt
    || event.currency !== 'INR'
    || !['DRAFT', 'PUBLISHED'].includes(event.status)
    || hasEventValidationErrors(validateEventInput(event, event.status === 'PUBLISHED'))
  ) throw new Error('Event data is invalid.')
  return event
}

function callableInput(input: FestivalEventInput): CallableEventInput {
  return {
    ...input,
    name: input.name.trim(), code: input.code.trim(), category: input.category.trim(), description: input.description.trim(),
    rules: input.rules.trim(), eligibility: input.eligibility.trim(), venue: input.venue.trim(),
    judgingCriteria: input.judgingCriteria.map((item) => item.trim()),
    prizes: input.prizes.map((prize) => ({ ...prize, label: prize.label.trim() })),
    registrationOpenAt: input.registrationOpenAt?.toISOString() ?? null,
    registrationCloseAt: input.registrationCloseAt?.toISOString() ?? null,
    startsAt: input.startsAt?.toISOString() ?? null,
    endsAt: input.endsAt?.toISOString() ?? null,
  }
}

export class FirestoreEventRepository implements EventRepository {
  private events(editionId: string) { return collection(firestore, 'editions', editionId, 'events') }

  async listForAdmin(editionId: string) {
    const snapshot = await getDocs(this.events(editionId))
    return snapshot.docs.map((item) => mapEvent(item.data(), editionId, item.id))
  }

  async listPublished(editionId: string) {
    const snapshot = await getDocs(query(this.events(editionId), where('editionId', '==', editionId), where('status', '==', 'PUBLISHED')))
    return snapshot.docs.map((item) => mapEvent(item.data(), editionId, item.id))
  }

  async getForAdmin(editionId: string, eventId: string) {
    const snapshot = await getDoc(doc(firestore, 'editions', editionId, 'events', eventId))
    return snapshot.exists() ? mapEvent(snapshot.data(), editionId, snapshot.id) : null
  }

  async getPublished(editionId: string, eventId: string) {
    try {
      const event = await this.getForAdmin(editionId, eventId)
      return event?.status === 'PUBLISHED' ? event : null
    } catch (error) {
      if (error instanceof FirebaseError && error.code === 'permission-denied') return null
      throw error
    }
  }

  create(editionId: string, input: FestivalEventInput) {
    return httpsCallable<{ editionId: string; event: CallableEventInput }, EventMutationResult>(functions, 'createEditionEvent')({ editionId, event: callableInput(input) }).then((result) => result.data)
  }

  update(editionId: string, eventId: string, input: FestivalEventInput) {
    return httpsCallable<{ editionId: string; eventId: string; event: CallableEventInput }, EventMutationResult>(functions, 'updateEditionEvent')({ editionId, eventId, event: callableInput(input) }).then((result) => result.data)
  }

  publish(editionId: string, eventId: string) {
    return httpsCallable<{ editionId: string; eventId: string }, EventMutationResult>(functions, 'publishEditionEvent')({ editionId, eventId }).then((result) => result.data)
  }
}
