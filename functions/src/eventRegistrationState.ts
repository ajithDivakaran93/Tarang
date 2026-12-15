import { createHash } from 'node:crypto'
import {
  Timestamp,
  type DocumentData,
  type DocumentReference,
  type DocumentSnapshot,
  type Firestore,
  type Transaction,
} from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'
import type { FestivalEvent } from '../../src/features/events/types/event'
import type { EditionMembershipContract } from '../../src/features/membership/types/membership'
import {
  PAYMENT_STATUSES,
  REGISTRATION_STATUSES,
  REGISTRATION_TYPES,
  type EventRegistrationContract,
} from '../../src/features/registrations/types/eventRegistration'
import { validateEventRegistrationContract } from '../../src/features/registrations/services/registrationValidation'
import { hasExactFields, parseExistingMembership } from './backendValidation'
import { parseStoredEvent } from './events'

export const PAYMENT_RESERVATION_MINUTES = 48 * 60
export const GROUP_CONFIRMATION_HOURS = 24

export const REGISTRATION_FIELDS = [
  'id', 'editionId', 'eventId', 'eventCodeSnapshot', 'eventNameSnapshot', 'type',
  'participantIds', 'participantTarangIds', 'confirmedParticipantIds', 'pendingParticipantIds',
  'initiatorUserId', 'companyId', 'companyNameSnapshot', 'origin',
  'paymentResponsibility', 'paymentOrderId', 'amountPaise', 'currency', 'status', 'paymentStatus',
  'idempotencyKey', 'expiresAt', 'cancelledAt', 'cancelledByUid', 'createdAt', 'updatedAt',
] as const

export function stableKey(...parts: string[]) {
  return createHash('sha256').update(parts.join('\u0000')).digest('hex')
}

export function participantCounterRef(database: Firestore, editionId: string, eventId: string, uid: string) {
  return database.doc(`editions/${editionId}/eventParticipantRegistrationCounters/${stableKey(eventId, uid)}`)
}

export function companyCounterRef(database: Firestore, editionId: string, eventId: string, companyId: string) {
  return database.doc(`editions/${editionId}/eventCompanyRegistrationCounters/${stableKey(eventId, companyId)}`)
}

export function eventCounterRef(database: Firestore, editionId: string, eventId: string) {
  return database.doc(`editions/${editionId}/eventRegistrationCounters/${eventId}`)
}

export function idempotencyRef(database: Firestore, editionId: string, uid: string, key: string) {
  return database.doc(`editions/${editionId}/eventRegistrationIdempotency/${stableKey(uid, key)}`)
}

export function requireRegistrationEvent(
  snapshot: DocumentSnapshot,
  editionId: string,
  eventId: string,
  now: Date,
  expectedType?: 'INDIVIDUAL' | 'GROUP',
): FestivalEvent {
  const parsed = parseStoredEvent(snapshot, editionId, eventId)
  if (parsed.data.status !== 'PUBLISHED') throw new HttpsError('failed-precondition', 'This event is not published.')
  if (expectedType && parsed.data.type !== expectedType) throw new HttpsError('failed-precondition', `This is not a ${expectedType.toLowerCase()} event.`)
  if (parsed.input.registrationOpenAt && now < parsed.input.registrationOpenAt) throw new HttpsError('failed-precondition', 'Event registration has not opened.')
  if (parsed.input.registrationCloseAt && now > parsed.input.registrationCloseAt) throw new HttpsError('failed-precondition', 'Event registration has closed.')
  return {
    ...parsed.input,
    id: eventId,
    editionId,
    status: parsed.data.status,
    currency: 'INR',
    publishedAt: parsed.data.publishedAt instanceof Timestamp ? parsed.data.publishedAt.toDate() : null,
    createdAt: parsed.data.createdAt.toDate(),
    updatedAt: parsed.data.updatedAt.toDate(),
  }
}

export function requireMembership(snapshot: DocumentSnapshot, editionId: string, uid: string) {
  const membership = parseExistingMembership(snapshot, editionId, uid)
  if (!membership) throw new HttpsError('failed-precondition', 'Join this edition before registering for events.')
  return membership
}

export function parseRegistration(snapshot: DocumentSnapshot, editionId: string, registrationId = snapshot.id) {
  if (!snapshot.exists) throw new HttpsError('not-found', 'Event registration was not found.')
  const data = snapshot.data() as DocumentData
  if (!hasExactFields(data, REGISTRATION_FIELDS)
    || data.id !== registrationId || data.editionId !== editionId
    || !REGISTRATION_TYPES.includes(data.type) || !REGISTRATION_STATUSES.includes(data.status)
    || !PAYMENT_STATUSES.includes(data.paymentStatus)
    || !(data.createdAt instanceof Timestamp) || !(data.updatedAt instanceof Timestamp)
    || (data.expiresAt !== null && !(data.expiresAt instanceof Timestamp))
    || (data.cancelledAt !== null && !(data.cancelledAt instanceof Timestamp))) {
    throw new HttpsError('failed-precondition', 'Event registration data is invalid.')
  }
  const contract: EventRegistrationContract = {
    ...data,
    expiresAt: data.expiresAt?.toDate() ?? null,
    cancelledAt: data.cancelledAt?.toDate() ?? null,
  } as EventRegistrationContract
  if (validateEventRegistrationContract(contract).length > 0) throw new HttpsError('failed-precondition', 'Event registration data is invalid.')
  return { contract, createdAt: data.createdAt as Timestamp, updatedAt: data.updatedAt as Timestamp }
}

interface CounterIdentity { editionId: string; eventId: string; userId?: string; companyId?: string }

export function readCounter(snapshot: DocumentSnapshot, identity: CounterIdentity) {
  if (!snapshot.exists) return { heldEntries: 0, confirmedEntries: 0 }
  const data = snapshot.data() as DocumentData
  const expectedFields = ['editionId', 'eventId', 'heldEntries', 'confirmedEntries', 'updatedAt', ...(identity.userId ? ['userId'] : []), ...(identity.companyId ? ['companyId'] : [])]
  if (!hasExactFields(data, expectedFields)
    || data.editionId !== identity.editionId || data.eventId !== identity.eventId
    || (identity.userId && data.userId !== identity.userId)
    || (identity.companyId && data.companyId !== identity.companyId)
    || !Number.isSafeInteger(data.heldEntries) || data.heldEntries < 0
    || !Number.isSafeInteger(data.confirmedEntries) || data.confirmedEntries < 0
    || data.confirmedEntries > data.heldEntries || !(data.updatedAt instanceof Timestamp)) {
    throw new HttpsError('failed-precondition', 'Registration counter state is invalid.')
  }
  return { heldEntries: data.heldEntries as number, confirmedEntries: data.confirmedEntries as number }
}

export function writeCounter(
  transaction: Transaction,
  ref: DocumentReference,
  identity: CounterIdentity,
  value: { heldEntries: number; confirmedEntries: number },
  now: Timestamp,
) {
  if (value.heldEntries < 0 || value.confirmedEntries < 0 || value.confirmedEntries > value.heldEntries) throw new HttpsError('failed-precondition', 'Registration counter update is invalid.')
  transaction.set(ref, { ...identity, ...value, updatedAt: now })
}

export function membershipSnapshot(membership: EditionMembershipContract) {
  return { companyId: membership.companyId, companyNameSnapshot: membership.companyNameSnapshot }
}

export function sanitizedRegistration(registration: EventRegistrationContract, createdAt: Date, updatedAt: Date) {
  return {
    registration: {
      ...registration,
      expiresAt: registration.expiresAt?.toISOString() ?? null,
      cancelledAt: registration.cancelledAt?.toISOString() ?? null,
      createdAt: createdAt.toISOString(),
      updatedAt: updatedAt.toISOString(),
    },
  }
}
