import { isVisibleRegistration } from './registrationVisibility'
import { normalizeGroupRoster, type GroupRosterMember } from '../types/groupRoster'
import { validateFirebaseIdentifier } from '@/features/membership/services/membershipValidation'
import type { EventRegistrationRepository } from '../repositories/EventRegistrationRepository'
import { validateIdempotencyKey, validateMemberTarangIds } from './registrationValidation'

function requiredId(value: string, label: string) {
  const error = validateFirebaseIdentifier(value, label)
  if (error) throw new Error(error)
}

export function eventRegistrationErrorMessage(error: unknown) {
  const code = error && typeof error === 'object' && 'code' in error ? String(error.code).replace(/^functions\//, '') : ''
  if (code === 'resource-exhausted' && error instanceof Error && /maximum of 5 individual events/i.test(error.message)) return 'You have reached the five-solo-event limit. Cancel an existing solo entry to register for another.'
  if (code === 'resource-exhausted') return 'This event or your allowed entry limit has been reached.'
  if (code === 'failed-precondition') return 'Registration is unavailable because an eligibility, lifecycle, or invitation condition changed.'
  if (code === 'deadline-exceeded') return 'This reservation or invitation has expired.'
  if (code === 'permission-denied') return 'You are not authorized to perform this registration action.'
  if (code === 'already-exists') return 'This request conflicts with an existing registration.'
  return 'The registration action could not be completed. Please try again.'
}

export class EventRegistrationService {
  constructor(private readonly repository: EventRegistrationRepository) {}
  listMine(editionId: string) { requiredId(editionId, 'Edition ID'); return this.repository.listMine(editionId).then(items => items.filter(isVisibleRegistration)) }
  createIndividual(editionId: string, eventId: string, key: string) { requiredId(editionId, 'Edition ID'); requiredId(eventId, 'Event ID'); const error = validateIdempotencyKey(key); if (error) throw new Error(error); return this.repository.createIndividual(editionId, eventId, key) }
  createGroup(editionId: string, eventId: string, memberTarangIds: string[], key: string) { requiredId(editionId, 'Edition ID'); requiredId(eventId, 'Event ID'); const memberError = validateMemberTarangIds(memberTarangIds); const keyError = validateIdempotencyKey(key); if (memberError || keyError) throw new Error(memberError ?? keyError ?? 'Invalid registration.'); return this.repository.createGroup(editionId, eventId, memberTarangIds, key) }
  createCoordinatorGroup(editionId: string, eventId: string, members: GroupRosterMember[], key: string) { requiredId(editionId, 'Edition ID'); requiredId(eventId, 'Event ID'); const error = validateIdempotencyKey(key); if (error) throw new Error(error); if (!this.repository.createCoordinatorGroup) throw new Error('Group registration unavailable.'); return this.repository.createCoordinatorGroup(editionId, eventId, normalizeGroupRoster(members), key) }
  respond(editionId: string, registrationId: string, decision: 'ACCEPT' | 'DECLINE', origin: 'PARTICIPANT' | 'COMPANY' = 'PARTICIPANT') { requiredId(editionId, 'Edition ID'); requiredId(registrationId, 'Registration ID'); return origin === 'COMPANY' ? this.repository.respondToCompanyConsent(editionId, registrationId, decision) : this.repository.respondToGroup(editionId, registrationId, decision) }
  cancel(editionId: string, registrationId: string) { requiredId(editionId, 'Edition ID'); requiredId(registrationId, 'Registration ID'); return this.repository.cancel(editionId, registrationId) }
}
