import { requireMappedHrIdentity } from './hrClaimIdentity'
import { readVisibleRegistrationDocuments } from './registrationVisibility'
import { parseRosterMembers } from './groupRosters'
import { reserveSoloSlots } from './soloRegistrationLimit'
import { requireTestAccess } from './testEditionAccess'
import { readRequiredModel, modelAssignmentRef } from './modelRoles'
import { requireSharedCompanyQuota } from './sharedCompanyQuota'
import { requireGenderEligibility } from './genderEligibility'
import {
  Timestamp,
  type DocumentData,
  type DocumentSnapshot,
  type CollectionReference,
  type Firestore,
  type Transaction,
} from 'firebase-admin/firestore'
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import { validateFirebaseIdentifier } from '../../src/features/membership/services/membershipValidation'
import { validateIdempotencyKey, validateMemberTarangIds } from '../../src/features/registrations/services/registrationValidation'
import type { EventRegistrationContract } from '../../src/features/registrations/types/eventRegistration'
import {
  hasExactFields,
  isRecord,
  requireAuthenticatedUid,
  requireEligibleEdition,
  requireEligibleGlobalUser,
  throwSanitizedCallableError,
} from './backendValidation'
import {
  GROUP_CONFIRMATION_HOURS,
  stableKey,
  PAYMENT_RESERVATION_MINUTES,
  companyCounterRef,
  eventCounterRef,
  idempotencyRef,
  membershipSnapshot,
  parseRegistration,
  participantCounterRef,
  readCounter,
  requireMembership,
  requireRegistrationEvent,
  sanitizedRegistration,
  writeCounter,
} from './eventRegistrationState'

type RegistrationResult = ReturnType<typeof sanitizedRegistration>

function invalid(message: string): never { throw new HttpsError('invalid-argument', message) }
function exact(data: Record<string, unknown>, fields: readonly string[]) {
  if (Object.keys(data).length !== fields.length || !fields.every((field) => field in data)) invalid(`Request data must contain only ${fields.join(', ')}.`)
}
function identifier(value: unknown, label: string) {
  if (typeof value !== 'string') invalid(`${label} is required.`)
  const error = validateFirebaseIdentifier(value, label)
  if (error) invalid(error)
  return value
}
function requestKey(value: unknown) {
  if (typeof value !== 'string') invalid('Request key is required.')
  const error = validateIdempotencyKey(value)
  if (error) invalid(error)
  return value
}
function nowTimestamp() { return Timestamp.now() }
function later(now: Timestamp, milliseconds: number) { return Timestamp.fromMillis(now.toMillis() + milliseconds) }

interface BaseInput { editionId: string; eventId: string; idempotencyKey: string }

function parseBaseInput(data: unknown): BaseInput {
  if (!isRecord(data)) invalid('Edition, event and request key are required.')
  exact(data, ['editionId', 'eventId', 'idempotencyKey'])
  return { editionId: identifier(data.editionId, 'Edition ID'), eventId: identifier(data.eventId, 'Event ID'), idempotencyKey: requestKey(data.idempotencyKey) }
}

function parseGroupInput(data: unknown): BaseInput & { memberTarangIds: string[] } {
  if (!isRecord(data)) invalid('Edition, event, members and request key are required.')
  exact(data, ['editionId', 'eventId', 'memberTarangIds', 'idempotencyKey'])
  if (!Array.isArray(data.memberTarangIds) || data.memberTarangIds.some((value) => typeof value !== 'string')) invalid('Member Tarang IDs must be a list of strings.')
  const memberTarangIds = (data.memberTarangIds as string[]).map((value) => value.trim().toUpperCase())
  const error = validateMemberTarangIds(memberTarangIds)
  if (error) invalid(error)
  return { editionId: identifier(data.editionId, 'Edition ID'), eventId: identifier(data.eventId, 'Event ID'), idempotencyKey: requestKey(data.idempotencyKey), memberTarangIds }
}

function idempotencyFingerprint(operation: 'INDIVIDUAL' | 'GROUP', input: BaseInput, members: string[] = []) {
  return JSON.stringify({ operation, editionId: input.editionId, eventId: input.eventId, members: [...members].sort() })
}

async function existingIdempotentResult(
  transaction: Transaction,
  snapshot: DocumentSnapshot,
  registrationCollection: CollectionReference,
  editionId: string,
  uid: string,
  key: string,
  fingerprint: string,
) {
  if (!snapshot.exists) return null
  const data = snapshot.data() as DocumentData
  if (!hasExactFields(data, ['editionId', 'userId', 'idempotencyKey', 'fingerprint', 'registrationId', 'createdAt'])
    || data.editionId !== editionId || data.userId !== uid || data.idempotencyKey !== key
    || data.fingerprint !== fingerprint || typeof data.registrationId !== 'string'
    || !(data.createdAt instanceof Timestamp)) {
    throw new HttpsError('already-exists', 'This request key is already associated with another operation.')
  }
  const registrationSnapshot = await transaction.get(registrationCollection.doc(data.registrationId))
  const parsed = parseRegistration(registrationSnapshot, editionId, data.registrationId)
  if (parsed.contract.initiatorUserId !== uid || parsed.contract.idempotencyKey !== key) throw new HttpsError('failed-precondition', 'Registration retry state is invalid.')
  return sanitizedRegistration(parsed.contract, parsed.createdAt.toDate(), parsed.updatedAt.toDate())
}

function registrationDocument(contract: EventRegistrationContract, now: Timestamp) {
  return {
    ...contract,
    expiresAt: contract.expiresAt ? Timestamp.fromDate(contract.expiresAt) : null,
    cancelledAt: contract.cancelledAt ? Timestamp.fromDate(contract.cancelledAt) : null,
    createdAt: now,
    updatedAt: now,
  }
}

function counterLimit(current: { heldEntries: number }, maximum: number | null, message: string) {
  if (maximum !== null && current.heldEntries >= maximum) throw new HttpsError('resource-exhausted', message)
}

export function createIndividualEventRegistrationHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>): Promise<RegistrationResult> => {
    const uid = requireAuthenticatedUid(request); const input = parseBaseInput(request.data)
    const userRef = database.doc(`users/${uid}`); const editionRef = database.doc(`editions/${input.editionId}`)
    const membershipRef = database.doc(`editions/${input.editionId}/memberships/${uid}`); const eventRef = database.doc(`editions/${input.editionId}/events/${input.eventId}`)
    const registrations = database.collection(`editions/${input.editionId}/eventRegistrations`); const registrationRef = registrations.doc()
    const idemRef = idempotencyRef(database, input.editionId, uid, input.idempotencyKey)
    const participantRef = participantCounterRef(database, input.editionId, input.eventId, uid)
    const aggregateRef = eventCounterRef(database, input.editionId, input.eventId)
    const fingerprint = idempotencyFingerprint('INDIVIDUAL', input)
    try {
      return await database.runTransaction(async (transaction) => {
        const [user, edition, membershipDoc, eventDoc, idem, participantDoc, aggregateDoc] = await Promise.all([
          transaction.get(userRef), transaction.get(editionRef), transaction.get(membershipRef), transaction.get(eventRef), transaction.get(idemRef), transaction.get(participantRef), transaction.get(aggregateRef),
        ])
        await requireTestAccess(database, input.editionId, [uid], transaction)
        requireEligibleGlobalUser(user, uid)
        const retry = await existingIdempotentResult(transaction, idem, registrations, input.editionId, uid, input.idempotencyKey, fingerprint)
        if (retry) return retry
        requireEligibleEdition(edition, input.editionId)
        const membership = requireMembership(membershipDoc, input.editionId, uid)
        const now = nowTimestamp(); const event = requireRegistrationEvent(eventDoc, input.editionId, input.eventId, now.toDate(), 'INDIVIDUAL')
        await requireMappedHrIdentity(database,transaction,input.editionId,[uid])
        await requireGenderEligibility(database, event, input.editionId, [uid], transaction)
        const companyRef = companyCounterRef(database, input.editionId, input.eventId, membership.companyId)
        const companyDoc = await transaction.get(companyRef)
        const participant = readCounter(participantDoc, { editionId: input.editionId, eventId: input.eventId, userId: uid })
        const company = readCounter(companyDoc, { editionId: input.editionId, eventId: input.eventId, companyId: membership.companyId })
        const aggregate = readCounter(aggregateDoc, { editionId: input.editionId, eventId: input.eventId })
        counterLimit(participant, event.maxEntriesPerParticipant, 'Your entry limit for this event has been reached.')
        counterLimit(company, event.maxEntriesPerCompany, 'Your company entry limit for this event has been reached.')
        counterLimit(aggregate, event.capacity, 'This event has reached capacity.')
        const model = await readRequiredModel(database, event, uid, membership.companyId, transaction)
        await requireSharedCompanyQuota(database, transaction, input.editionId, membership.companyId, new Map([[input.eventId, 1]]))
        await reserveSoloSlots(database, transaction, input.editionId, new Map([[uid, 1]]))
        const free = event.feeAmountPaise === 0
        const contract: EventRegistrationContract = {
          id: registrationRef.id, editionId: input.editionId, eventId: input.eventId,
          eventCodeSnapshot: event.code, eventNameSnapshot: event.name, type: 'INDIVIDUAL', participantIds: [uid],
          participantTarangIds: [membership.tarangId], confirmedParticipantIds: [uid], pendingParticipantIds: [],
          initiatorUserId: uid, ...membershipSnapshot(membership), origin: 'PARTICIPANT', paymentResponsibility: { type: 'PARTICIPANT', userId: uid, companyId: null, batchId: null }, paymentOrderId: null,
          amountPaise: event.feeAmountPaise, currency: 'INR', status: free ? 'CONFIRMED' : 'PENDING_PAYMENT',
          paymentStatus: free ? 'NOT_REQUIRED' : 'PENDING', idempotencyKey: input.idempotencyKey,
          expiresAt: free ? null : later(now, PAYMENT_RESERVATION_MINUTES * 60_000).toDate(), cancelledAt: null, cancelledByUid: null,
        }
        writeCounter(transaction, participantRef, { editionId: input.editionId, eventId: input.eventId, userId: uid }, { heldEntries: participant.heldEntries + 1, confirmedEntries: participant.confirmedEntries + (free ? 1 : 0) }, now)
        writeCounter(transaction, companyRef, { editionId: input.editionId, eventId: input.eventId, companyId: membership.companyId }, { heldEntries: company.heldEntries + 1, confirmedEntries: company.confirmedEntries + (free ? 1 : 0) }, now)
        writeCounter(transaction, aggregateRef, { editionId: input.editionId, eventId: input.eventId }, { heldEntries: aggregate.heldEntries + 1, confirmedEntries: aggregate.confirmedEntries + (free ? 1 : 0) }, now)
        transaction.create(registrationRef, registrationDocument(contract, now))
        if (model) transaction.create(modelAssignmentRef(database, input.editionId, registrationRef.id), { editionId: input.editionId, eventId: input.eventId, registrationId: registrationRef.id, competitorUid: uid, ...model, createdAt: now })
        transaction.create(idemRef, { editionId: input.editionId, userId: uid, idempotencyKey: input.idempotencyKey, fingerprint, registrationId: registrationRef.id, createdAt: now })
        return sanitizedRegistration(contract, now.toDate(), now.toDate())
      })
    } catch (error) { throwSanitizedCallableError(error, 'Unable to create the individual registration.') }
  }
}

async function resolveMemberDocs(transaction: Transaction, database: Firestore, editionId: string, tarangIds: string[]) {
  const collection = database.collection(`editions/${editionId}/memberships`)
  const results = await Promise.all(tarangIds.map((tarangId) => transaction.get(collection.where('tarangId', '==', tarangId).limit(2))))
  return results.map((result, index) => {
    if (result.size !== 1) throw new HttpsError('failed-precondition', `Member ${index + 1} could not be verified for this edition.`)
    return result.docs[0]
  })
}

export function createGroupEventRegistrationHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>): Promise<RegistrationResult> => {
    const uid = requireAuthenticatedUid(request); const input = parseGroupInput(request.data)
    try {
      const userRef = database.doc(`users/${uid}`); const editionRef = database.doc(`editions/${input.editionId}`)
      const initiatorMembershipRef = database.doc(`editions/${input.editionId}/memberships/${uid}`); const eventRef = database.doc(`editions/${input.editionId}/events/${input.eventId}`)
      const registrations = database.collection(`editions/${input.editionId}/eventRegistrations`); const registrationRef = registrations.doc()
      const idemRef = idempotencyRef(database, input.editionId, uid, input.idempotencyKey); const participantRef = participantCounterRef(database, input.editionId, input.eventId, uid)
      const fingerprint = idempotencyFingerprint('GROUP', input, input.memberTarangIds)
      return await database.runTransaction(async (transaction) => {
        const [user, edition, initiatorDoc, eventDoc, idem, participantDoc] = await Promise.all([
          transaction.get(userRef), transaction.get(editionRef), transaction.get(initiatorMembershipRef), transaction.get(eventRef), transaction.get(idemRef), transaction.get(participantRef),
        ])
        await requireTestAccess(database, input.editionId, [uid], transaction)
        requireEligibleGlobalUser(user, uid)
        const retry = await existingIdempotentResult(transaction, idem, registrations, input.editionId, uid, input.idempotencyKey, fingerprint)
        if (retry) return retry
        requireEligibleEdition(edition, input.editionId)
        const initiator = requireMembership(initiatorDoc, input.editionId, uid); const now = nowTimestamp()
        const event = requireRegistrationEvent(eventDoc, input.editionId, input.eventId, now.toDate(), 'GROUP')
        const memberDocs = await resolveMemberDocs(transaction, database, input.editionId, input.memberTarangIds)
        const memberUserDocs = await Promise.all(memberDocs.map((doc) => transaction.get(database.doc(`users/${doc.id}`))))
        const members = memberDocs.map((doc) => requireMembership(doc, input.editionId, doc.id))
        memberUserDocs.forEach((doc, index) => requireEligibleGlobalUser(doc, members[index].userId))
        if (members.some((member) => member.userId === uid) || new Set(members.map((member) => member.userId)).size !== members.length) invalid('Group members must be unique and must not repeat the initiator.')
        if (members.some((member) => member.companyId !== initiator.companyId)) throw new HttpsError('failed-precondition', 'All group members must belong to the same edition company.')
        const participantIds = [uid, ...members.map((member) => member.userId)]
        await requireTestAccess(database, input.editionId, participantIds, transaction)
        await requireMappedHrIdentity(database,transaction,input.editionId,participantIds)
        await requireGenderEligibility(database, event, input.editionId, participantIds, transaction)
        if (participantIds.length < event.minParticipants || (event.maxParticipants !== null && participantIds.length > event.maxParticipants)) throw new HttpsError('failed-precondition', `This event requires ${event.minParticipants}${event.maxParticipants === null ? ' or more' : '–' + event.maxParticipants} participants.`)
        const participant = readCounter(participantDoc, { editionId: input.editionId, eventId: input.eventId, userId: uid })
        counterLimit(participant, event.maxEntriesPerParticipant, 'Your entry limit for this event has been reached.')
        const contract: EventRegistrationContract = {
          id: registrationRef.id, editionId: input.editionId, eventId: input.eventId,
          eventCodeSnapshot: event.code, eventNameSnapshot: event.name, type: 'GROUP', participantIds,
          participantTarangIds: [initiator.tarangId, ...members.map((member) => member.tarangId)], confirmedParticipantIds: [uid], pendingParticipantIds: members.map((member) => member.userId),
          initiatorUserId: uid, ...membershipSnapshot(initiator), origin: 'PARTICIPANT', paymentResponsibility: { type: 'PARTICIPANT', userId: uid, companyId: null, batchId: null }, paymentOrderId: null,
          amountPaise: event.feeAmountPaise, currency: 'INR', status: 'PENDING_MEMBER_CONFIRMATION', paymentStatus: event.feeAmountPaise === 0 ? 'NOT_REQUIRED' : 'NOT_STARTED',
          idempotencyKey: input.idempotencyKey, expiresAt: later(now, GROUP_CONFIRMATION_HOURS * 60 * 60_000).toDate(), cancelledAt: null, cancelledByUid: null,
        }
        writeCounter(transaction, participantRef, { editionId: input.editionId, eventId: input.eventId, userId: uid }, { heldEntries: participant.heldEntries + 1, confirmedEntries: participant.confirmedEntries }, now)
        transaction.create(registrationRef, registrationDocument(contract, now))
        transaction.create(idemRef, { editionId: input.editionId, userId: uid, idempotencyKey: input.idempotencyKey, fingerprint, registrationId: registrationRef.id, createdAt: now })
        return sanitizedRegistration(contract, now.toDate(), now.toDate())
      })
    } catch (error) { throwSanitizedCallableError(error, 'Unable to create the group registration.') }
  }
}

export function createCoordinatorGroupRegistrationHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>): Promise<RegistrationResult> => {
    const uid = requireAuthenticatedUid(request); const data = request.data
    if (!isRecord(data)) invalid('Group registration details are required.')
    exact(data, ['editionId', 'eventId', 'members', 'idempotencyKey'])
    const input = parseBaseInput({ editionId: data.editionId, eventId: data.eventId, idempotencyKey: data.idempotencyKey })
    const members = parseRosterMembers(data.members)
    try {
      const userRef = database.doc(`users/${uid}`); const editionRef = database.doc(`editions/${input.editionId}`)
      const initiatorMembershipRef = database.doc(`editions/${input.editionId}/memberships/${uid}`); const eventRef = database.doc(`editions/${input.editionId}/events/${input.eventId}`)
      const registrations = database.collection(`editions/${input.editionId}/eventRegistrations`); const registrationRef = registrations.doc()
      const idemRef = idempotencyRef(database, input.editionId, uid, input.idempotencyKey); const participantRef = participantCounterRef(database, input.editionId, input.eventId, uid)
      const fingerprint = stableKey('COORDINATOR_GROUP', input.editionId, input.eventId, JSON.stringify(members))
      return await database.runTransaction(async (transaction) => {
        const [user, edition, initiatorDoc, eventDoc, idem, participantDoc] = await Promise.all([
          transaction.get(userRef), transaction.get(editionRef), transaction.get(initiatorMembershipRef), transaction.get(eventRef), transaction.get(idemRef), transaction.get(participantRef),
        ])
        await requireTestAccess(database, input.editionId, [uid], transaction)
        requireEligibleGlobalUser(user, uid)
        const retry = await existingIdempotentResult(transaction, idem, registrations, input.editionId, uid, input.idempotencyKey, fingerprint)
        if (retry) return retry
        requireEligibleEdition(edition, input.editionId)
        const initiator = requireMembership(initiatorDoc, input.editionId, uid); const now = nowTimestamp()
        const event = requireRegistrationEvent(eventDoc, input.editionId, input.eventId, now.toDate(), 'GROUP')
        await requireMappedHrIdentity(database,transaction,input.editionId,[uid])
        await requireGenderEligibility(database, event, input.editionId, [uid], transaction)
        const maximum = Math.min(50, event.maxParticipants ?? 50)
        if (members.length + 1 > maximum) invalid('The group exceeds the maximum participant count.')
        const coordinatorMobile = String(user.data()?.mobileE164 ?? '').replace(/^\+91/, '')
        if (members.some(member => member.mobile === coordinatorMobile)) invalid('Do not add the coordinator again.')
        const aggregateRef = eventCounterRef(database, input.editionId, input.eventId)
        const companyRef = companyCounterRef(database, input.editionId, input.eventId, initiator.companyId)
        const [aggregateDoc, companyDoc] = await Promise.all([transaction.get(aggregateRef), transaction.get(companyRef)])
        const participant = readCounter(participantDoc, { editionId: input.editionId, eventId: input.eventId, userId: uid })
        const aggregate = readCounter(aggregateDoc, { editionId: input.editionId, eventId: input.eventId })
        const company = readCounter(companyDoc, { editionId: input.editionId, eventId: input.eventId, companyId: initiator.companyId })
        counterLimit(participant, event.maxEntriesPerParticipant, 'Your entry limit for this event has been reached.')
        counterLimit(company, event.maxEntriesPerCompany, 'Your company entry limit for this event has been reached.')
        counterLimit(aggregate, event.capacity, 'This event has reached capacity.')
        await requireSharedCompanyQuota(database, transaction, input.editionId, initiator.companyId, new Map([[input.eventId, 1]]))
        const free = event.feeAmountPaise === 0
        const participantIds = [uid]
        const contract: EventRegistrationContract = {
          id: registrationRef.id, editionId: input.editionId, eventId: input.eventId,
          eventCodeSnapshot: event.code, eventNameSnapshot: event.name, type: 'GROUP', participantIds,
          participantTarangIds: [initiator.tarangId], confirmedParticipantIds: [uid], pendingParticipantIds: [],
          initiatorUserId: uid, ...membershipSnapshot(initiator), origin: 'PARTICIPANT', paymentResponsibility: { type: 'PARTICIPANT', userId: uid, companyId: null, batchId: null }, paymentOrderId: null,
          amountPaise: event.feeAmountPaise, currency: 'INR', status: free ? 'CONFIRMED' : 'PENDING_PAYMENT', paymentStatus: free ? 'NOT_REQUIRED' : 'PENDING',
          idempotencyKey: input.idempotencyKey, expiresAt: free ? null : later(now, PAYMENT_RESERVATION_MINUTES * 60_000).toDate(), cancelledAt: null, cancelledByUid: null,
        }
        writeCounter(transaction, participantRef, { editionId: input.editionId, eventId: input.eventId, userId: uid }, { heldEntries: participant.heldEntries + 1, confirmedEntries: participant.confirmedEntries + (free ? 1 : 0) }, now)
        writeCounter(transaction, aggregateRef, { editionId: input.editionId, eventId: input.eventId }, { heldEntries: aggregate.heldEntries + 1, confirmedEntries: aggregate.confirmedEntries + (free ? 1 : 0) }, now)
        writeCounter(transaction, companyRef, { editionId: input.editionId, eventId: input.eventId, companyId: initiator.companyId }, { heldEntries: company.heldEntries + 1, confirmedEntries: company.confirmedEntries + (free ? 1 : 0) }, now)
        transaction.create(database.doc(`editions/${input.editionId}/groupRosters/${registrationRef.id}`), { editionId: input.editionId, registrationId: registrationRef.id, coordinatorUid: uid, members, revision: 1, updatedAt: now })
        transaction.create(registrationRef, registrationDocument(contract, now))
        transaction.create(idemRef, { editionId: input.editionId, userId: uid, idempotencyKey: input.idempotencyKey, fingerprint, registrationId: registrationRef.id, createdAt: now })
        return sanitizedRegistration(contract, now.toDate(), now.toDate())
      })
    } catch (error) { throwSanitizedCallableError(error, 'Unable to create the group registration.') }
  }
}

function terminal(status: EventRegistrationContract['status']) { return ['CONFIRMED', 'CANCELLED', 'DECLINED', 'EXPIRED'].includes(status) }

export async function releaseRegistration(
  database: Firestore,
  transaction: Transaction,
  registration: EventRegistrationContract,
  participantSnapshots: DocumentSnapshot[],
  eventSnapshot: DocumentSnapshot,
  companySnapshot: DocumentSnapshot,
  now: Timestamp,
) {
  const capacityHeld = registration.status === 'PENDING_PAYMENT'
  registration.confirmedParticipantIds.forEach((participantId, index) => {
    const ref = participantCounterRef(database, registration.editionId, registration.eventId, participantId)
    const value = readCounter(participantSnapshots[index], { editionId: registration.editionId, eventId: registration.eventId, userId: participantId })
    writeCounter(transaction, ref, { editionId: registration.editionId, eventId: registration.eventId, userId: participantId }, { heldEntries: value.heldEntries - 1, confirmedEntries: value.confirmedEntries }, now)
  })
  if (capacityHeld) {
    const aggregate = readCounter(eventSnapshot, { editionId: registration.editionId, eventId: registration.eventId })
    const company = readCounter(companySnapshot, { editionId: registration.editionId, eventId: registration.eventId, companyId: registration.companyId })
    writeCounter(transaction, eventCounterRef(database, registration.editionId, registration.eventId), { editionId: registration.editionId, eventId: registration.eventId }, { heldEntries: aggregate.heldEntries - 1, confirmedEntries: aggregate.confirmedEntries }, now)
    writeCounter(transaction, companyCounterRef(database, registration.editionId, registration.eventId, registration.companyId), { editionId: registration.editionId, eventId: registration.eventId, companyId: registration.companyId }, { heldEntries: company.heldEntries - 1, confirmedEntries: company.confirmedEntries }, now)
  }
}

export function respondToGroupEventRegistrationHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>): Promise<RegistrationResult> => {
    const uid = requireAuthenticatedUid(request)
    if (!isRecord(request.data)) invalid('Edition, registration and decision are required.')
    exact(request.data, ['editionId', 'registrationId', 'decision'])
    const editionId = identifier(request.data.editionId, 'Edition ID'); const registrationId = identifier(request.data.registrationId, 'Registration ID')
    if (request.data.decision !== 'ACCEPT' && request.data.decision !== 'DECLINE') invalid('Decision must be ACCEPT or DECLINE.')
    const decision = request.data.decision
    try {
      const registrationRef = database.doc(`editions/${editionId}/eventRegistrations/${registrationId}`)
      return await database.runTransaction(async (transaction) => {
        const registrationDoc = await transaction.get(registrationRef); const parsed = parseRegistration(registrationDoc, editionId, registrationId); const registration = parsed.contract
        if (registration.type !== 'GROUP' || !registration.participantIds.includes(uid)) throw new HttpsError('permission-denied', 'This group invitation is not available to this account.')
        if (terminal(registration.status)) {
          if ((decision === 'ACCEPT' && registration.confirmedParticipantIds.includes(uid)) || (decision === 'DECLINE' && registration.status === 'DECLINED')) return sanitizedRegistration(registration, parsed.createdAt.toDate(), parsed.updatedAt.toDate())
          throw new HttpsError('failed-precondition', 'This group registration is already resolved.')
        }
        if (registration.status !== 'PENDING_MEMBER_CONFIRMATION' || !registration.pendingParticipantIds.includes(uid)) throw new HttpsError('failed-precondition', 'This invitation is not awaiting your response.')
        const editionRef = database.doc(`editions/${editionId}`); const eventRef = database.doc(`editions/${editionId}/events/${registration.eventId}`)
        const participantRefs = registration.participantIds.map((id) => participantCounterRef(database, editionId, registration.eventId, id))
        const userRefs = registration.participantIds.map((id) => database.doc(`users/${id}`))
        const membershipRefs = registration.participantIds.map((id) => database.doc(`editions/${editionId}/memberships/${id}`))
        const aggregateRef = eventCounterRef(database, editionId, registration.eventId); const companyRef = companyCounterRef(database, editionId, registration.eventId, registration.companyId)
        const snapshots = await Promise.all([
          transaction.get(editionRef), transaction.get(eventRef), transaction.get(aggregateRef), transaction.get(companyRef),
          ...userRefs.map((ref) => transaction.get(ref)), ...membershipRefs.map((ref) => transaction.get(ref)), ...participantRefs.map((ref) => transaction.get(ref)),
        ])
        const [edition, eventDoc, aggregateDoc, companyDoc] = snapshots
        const offset = 4; const userDocs = snapshots.slice(offset, offset + userRefs.length); const membershipDocs = snapshots.slice(offset + userRefs.length, offset + userRefs.length + membershipRefs.length); const participantDocs = snapshots.slice(offset + userRefs.length + membershipRefs.length)
        const callerIndex = registration.participantIds.indexOf(uid)
        await requireTestAccess(database, editionId, decision === 'ACCEPT' ? registration.participantIds : [uid], transaction)
        requireEligibleGlobalUser(userDocs[callerIndex], uid); requireEligibleEdition(edition, editionId)
        const membership = requireMembership(membershipDocs[callerIndex], editionId, uid)
        if (membership.companyId !== registration.companyId) throw new HttpsError('failed-precondition', 'Your edition company no longer matches this group entry.')
        const now = nowTimestamp(); const event = requireRegistrationEvent(eventDoc, editionId, registration.eventId, now.toDate(), 'GROUP')
        if (decision === 'ACCEPT') { await requireMappedHrIdentity(database,transaction,editionId,registration.participantIds); await requireGenderEligibility(database, event, editionId, registration.participantIds, transaction) }
        if (registration.expiresAt && registration.expiresAt <= now.toDate()) throw new HttpsError('deadline-exceeded', 'This group invitation has expired.')
        if (decision === 'DECLINE') {
          const confirmedDocs = registration.confirmedParticipantIds.map((id) => participantDocs[registration.participantIds.indexOf(id)])
          await releaseRegistration(database, transaction, registration, confirmedDocs, aggregateDoc, companyDoc, now)
          const updated = { ...registration, status: 'DECLINED' as const, expiresAt: null }
          transaction.update(registrationRef, { status: 'DECLINED', expiresAt: null, updatedAt: now })
          return sanitizedRegistration(updated, parsed.createdAt.toDate(), now.toDate())
        }
        const nextConfirmed = [...registration.confirmedParticipantIds, uid]; const nextPending = registration.pendingParticipantIds.filter((id) => id !== uid); const last = nextPending.length === 0
        const participantValues = participantRefs.map((ref, index) => ({ ref, uid: registration.participantIds[index], value: readCounter(participantDocs[index], { editionId, eventId: registration.eventId, userId: registration.participantIds[index] }) }))
        const current = participantValues.find((item) => item.uid === uid)
        if (!current) throw new HttpsError('internal', 'Participant counter could not be resolved.')
        counterLimit(current.value, event.maxEntriesPerParticipant, 'Your entry limit for this event has been reached.')
        if (!last) {
          writeCounter(transaction, current.ref, { editionId, eventId: registration.eventId, userId: uid }, { heldEntries: current.value.heldEntries + 1, confirmedEntries: current.value.confirmedEntries }, now)
          const updated = { ...registration, confirmedParticipantIds: nextConfirmed, pendingParticipantIds: nextPending }
          transaction.update(registrationRef, { confirmedParticipantIds: nextConfirmed, pendingParticipantIds: nextPending, updatedAt: now })
          return sanitizedRegistration(updated, parsed.createdAt.toDate(), now.toDate())
        }
        registration.participantIds.forEach((participantId, index) => {
          requireEligibleGlobalUser(userDocs[index], participantId)
          const currentMembership = requireMembership(membershipDocs[index], editionId, participantId)
          if (currentMembership.companyId !== registration.companyId) throw new HttpsError('failed-precondition', 'A group member is no longer eligible for this company entry.')
        })
        const aggregate = readCounter(aggregateDoc, { editionId, eventId: registration.eventId }); const company = readCounter(companyDoc, { editionId, eventId: registration.eventId, companyId: registration.companyId })
        counterLimit(aggregate, event.capacity, 'This event has reached capacity.'); counterLimit(company, event.maxEntriesPerCompany, 'The company entry limit for this event has been reached.')
        await requireSharedCompanyQuota(database, transaction, editionId, registration.companyId, new Map([[registration.eventId, 1]]))
        const free = registration.amountPaise === 0
        for (const item of participantValues) {
          const held = item.value.heldEntries + (item.uid === uid ? 1 : 0)
          writeCounter(transaction, item.ref, { editionId, eventId: registration.eventId, userId: item.uid }, { heldEntries: held, confirmedEntries: item.value.confirmedEntries + (free ? 1 : 0) }, now)
        }
        const status = free ? 'CONFIRMED' as const : 'PENDING_PAYMENT' as const; const paymentStatus = free ? 'NOT_REQUIRED' as const : 'PENDING' as const
        writeCounter(transaction, aggregateRef, { editionId, eventId: registration.eventId }, { heldEntries: aggregate.heldEntries + 1, confirmedEntries: aggregate.confirmedEntries + (free ? 1 : 0) }, now)
        writeCounter(transaction, companyRef, { editionId, eventId: registration.eventId, companyId: registration.companyId }, { heldEntries: company.heldEntries + 1, confirmedEntries: company.confirmedEntries + (free ? 1 : 0) }, now)
        const expiresAt = free ? null : later(now, PAYMENT_RESERVATION_MINUTES * 60_000).toDate(); const updated = { ...registration, confirmedParticipantIds: nextConfirmed, pendingParticipantIds: [], status, paymentStatus, expiresAt }
        transaction.update(registrationRef, { confirmedParticipantIds: nextConfirmed, pendingParticipantIds: [], status, paymentStatus, expiresAt: expiresAt ? Timestamp.fromDate(expiresAt) : null, updatedAt: now })
        return sanitizedRegistration(updated, parsed.createdAt.toDate(), now.toDate())
      })
    } catch (error) { throwSanitizedCallableError(error, 'Unable to respond to the group invitation.') }
  }
}

export function cancelEventRegistrationHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>): Promise<RegistrationResult> => {
    const uid = requireAuthenticatedUid(request)
    if (!isRecord(request.data)) invalid('Edition and registration are required.')
    exact(request.data, ['editionId', 'registrationId'])
    const editionId = identifier(request.data.editionId, 'Edition ID'); const registrationId = identifier(request.data.registrationId, 'Registration ID')
    try {
      const registrationRef = database.doc(`editions/${editionId}/eventRegistrations/${registrationId}`)
      return await database.runTransaction(async (transaction) => {
        const registrationDoc = await transaction.get(registrationRef); const parsed = parseRegistration(registrationDoc, editionId, registrationId); const registration = parsed.contract
        if (registration.initiatorUserId !== uid) throw new HttpsError('permission-denied', 'Only the registration initiator may cancel this entry.')
        if (registration.status === 'CANCELLED') return sanitizedRegistration(registration, parsed.createdAt.toDate(), parsed.updatedAt.toDate())
        if (!['PENDING_MEMBER_CONFIRMATION', 'PENDING_PAYMENT'].includes(registration.status)) throw new HttpsError('failed-precondition', 'This registration can no longer be cancelled.')
        if (registration.paymentOrderId !== null) throw new HttpsError('failed-precondition', 'An associated payment order must be resolved before withdrawal.')
        const userRef = database.doc(`users/${uid}`); const participantRefs = registration.confirmedParticipantIds.map((id) => participantCounterRef(database, editionId, registration.eventId, id)); const aggregateRef = eventCounterRef(database, editionId, registration.eventId); const companyRef = companyCounterRef(database, editionId, registration.eventId, registration.companyId)
        const [user, aggregateDoc, companyDoc, ...participantDocs] = await Promise.all([transaction.get(userRef), transaction.get(aggregateRef), transaction.get(companyRef), ...participantRefs.map((ref) => transaction.get(ref))])
        await requireTestAccess(database, editionId, [uid], transaction)
        requireEligibleGlobalUser(user, uid); const now = nowTimestamp()
        await releaseRegistration(database, transaction, registration, participantDocs, aggregateDoc, companyDoc, now)
        const updated = { ...registration, status: 'CANCELLED' as const, paymentStatus: registration.paymentStatus === 'PENDING' ? 'EXPIRED' as const : registration.paymentStatus, expiresAt: null, cancelledAt: now.toDate(), cancelledByUid: uid }
        transaction.update(registrationRef, { status: updated.status, paymentStatus: updated.paymentStatus, expiresAt: null, cancelledAt: now, cancelledByUid: uid, updatedAt: now })
        return sanitizedRegistration(updated, parsed.createdAt.toDate(), now.toDate())
      })
    } catch (error) { throwSanitizedCallableError(error, 'Unable to cancel this registration.') }
  }
}

export function listMyEventRegistrationsHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>) => {
    const uid = requireAuthenticatedUid(request)
    if (!isRecord(request.data)) invalid('Edition ID is required.')
    exact(request.data, ['editionId']); const editionId = identifier(request.data.editionId, 'Edition ID')
    try {
      const [user, membership] = await Promise.all([
        database.doc(`users/${uid}`).get(), database.doc(`editions/${editionId}/memberships/${uid}`).get(),
      ])
      await requireTestAccess(database, editionId, [uid])
      requireEligibleGlobalUser(user, uid); requireMembership(membership, editionId, uid)
      const registrations = await readVisibleRegistrationDocuments(database.collection(`editions/${editionId}/eventRegistrations`).where('participantIds', 'array-contains', uid))
      return { registrations: registrations.map((snapshot) => { const parsed = parseRegistration(snapshot, editionId); return sanitizedRegistration(parsed.contract, parsed.createdAt.toDate(), parsed.updatedAt.toDate()).registration }).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) }
    } catch (error) { throwSanitizedCallableError(error, 'Unable to load event registrations.') }
  }
}
