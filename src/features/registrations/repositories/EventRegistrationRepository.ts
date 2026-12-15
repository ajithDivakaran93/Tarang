import type { GroupRosterMember } from '../types/groupRoster'
import type { EventRegistration } from '../types/eventRegistration'

export interface EventRegistrationRepository {
  createIndividual(editionId: string, eventId: string, idempotencyKey: string): Promise<EventRegistration>
  createGroup(editionId: string, eventId: string, memberTarangIds: string[], idempotencyKey: string): Promise<EventRegistration>
  createCoordinatorGroup?(editionId: string, eventId: string, members: GroupRosterMember[], idempotencyKey: string): Promise<EventRegistration>
  listMine(editionId: string): Promise<EventRegistration[]>
  respondToGroup(editionId: string, registrationId: string, decision: 'ACCEPT' | 'DECLINE'): Promise<EventRegistration>
  respondToCompanyConsent(editionId: string, registrationId: string, decision: 'ACCEPT' | 'DECLINE'): Promise<EventRegistration>
  cancel(editionId: string, registrationId: string): Promise<EventRegistration>
}

export class EventRegistrationRepositoryError extends Error {
  constructor(public readonly code: string) { super(code) }
}
