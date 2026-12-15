import type { GroupRosterMember } from '../types/groupRoster'
import { FirebaseError } from 'firebase/app'
import { httpsCallable } from 'firebase/functions'
import { functions } from '@/lib/firebase'
import { validateEventRegistrationContract } from '../services/registrationValidation'
import type { EventRegistration } from '../types/eventRegistration'
import { EventRegistrationRepositoryError, type EventRegistrationRepository } from './EventRegistrationRepository'

function parseDate(value: unknown, label: string) {
  if (value === null) return null
  if (typeof value !== 'string') throw new Error(`${label} is invalid.`)
  const date = new Date(value)
  if (Number.isNaN(date.getTime()) || date.toISOString() !== value) throw new Error(`${label} is invalid.`)
  return date
}

function parseRegistration(value: unknown): EventRegistration {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Registration response is invalid.')
  const data = value as Record<string, unknown>
  const contract = {
    ...data,
    expiresAt: parseDate(data.expiresAt, 'Registration expiry'),
    cancelledAt: parseDate(data.cancelledAt, 'Cancellation time'),
  } as EventRegistration
  const createdAt = parseDate(data.createdAt, 'Creation time'); const updatedAt = parseDate(data.updatedAt, 'Update time')
  if (!createdAt || !updatedAt || validateEventRegistrationContract(contract).length > 0) throw new Error('Registration response is invalid.')
  return { ...contract, createdAt, updatedAt }
}

function result(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !('registration' in value)) throw new Error('Registration response is invalid.')
  return parseRegistration((value as { registration: unknown }).registration)
}

async function call<Input>(name: string, input: Input) {
  try { return await httpsCallable<Input, unknown>(functions, name)(input) }
  catch (error) {
    if (error instanceof FirebaseError && error.code.startsWith('functions/')) throw new EventRegistrationRepositoryError(error.code.replace('functions/', ''))
    throw error
  }
}

export class FirebaseEventRegistrationRepository implements EventRegistrationRepository {
  async createIndividual(editionId: string, eventId: string, idempotencyKey: string) { return result((await call('createIndividualEventRegistration', { editionId, eventId, idempotencyKey })).data) }
  async createGroup(editionId: string, eventId: string, memberTarangIds: string[], idempotencyKey: string) { return result((await call('createGroupEventRegistration', { editionId, eventId, memberTarangIds, idempotencyKey })).data) }
  async createCoordinatorGroup(editionId: string, eventId: string, members: GroupRosterMember[], idempotencyKey: string) { return result((await call('createCoordinatorGroupRegistration', { editionId, eventId, members, idempotencyKey })).data) }
  async listMine(editionId: string) {
    const response = (await call('listMyEventRegistrations', { editionId })).data
    if (!response || typeof response !== 'object' || Array.isArray(response) || !Array.isArray((response as { registrations?: unknown }).registrations)) throw new Error('Registration list response is invalid.')
    return ((response as { registrations: unknown[] }).registrations).map(parseRegistration)
  }
  async respondToGroup(editionId: string, registrationId: string, decision: 'ACCEPT' | 'DECLINE') { return result((await call('respondToGroupEventRegistration', { editionId, registrationId, decision })).data) }
  async respondToCompanyConsent(editionId: string, registrationId: string, decision: 'ACCEPT' | 'DECLINE') { return result((await call('respondToCompanyRegistrationConsent', { editionId, registrationId, decision })).data) }
  async cancel(editionId: string, registrationId: string) { return result((await call('cancelEventRegistration', { editionId, registrationId })).data) }
}
