import { requireMappedHrIdentity } from './hrClaimIdentity'
import { reserveSoloSlots } from './soloRegistrationLimit'
import { requireTestAccess } from './testEditionAccess'
import { readRequiredModel, modelAssignmentRef } from './modelRoles'
import { requireSharedCompanyQuota } from './sharedCompanyQuota'
import { requireGenderEligibility } from './genderEligibility'
import { Timestamp, type DocumentData, type DocumentSnapshot, type Firestore, type Transaction } from 'firebase-admin/firestore'
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import { validateCompanyBatchSubmissionSize } from '../../src/features/companyPortal/services/companyPortalValidation'
import type { CompanyBatchItemInput, CompanyBatchStatus } from '../../src/features/companyPortal/types/companyPortal'
import { validateFirebaseIdentifier } from '../../src/features/membership/services/membershipValidation'
import type { EventRegistrationContract } from '../../src/features/registrations/types/eventRegistration'
import { hasExactFields, isRecord, requireAuthenticatedUid, requireEligibleEdition, requireEligibleGlobalUser, throwSanitizedCallableError } from './backendValidation'
import { requireCompanyAuthority, requireCompanyPortalEdition } from './companyPortal'
import { PAYMENT_RESERVATION_MINUTES, companyCounterRef, eventCounterRef, parseRegistration, participantCounterRef, readCounter, requireMembership, requireRegistrationEvent, sanitizedRegistration, stableKey, writeCounter } from './eventRegistrationState'

const CONSENT_HOURS = 24
const EXPIRY_BATCH_SIZE = 50
const CONSENT_FIELDS = ['id', 'editionId', 'registrationId', 'batchId', 'companyId', 'userId', 'status', 'createdAt', 'updatedAt', 'expiresAt', 'respondedAt'] as const
const BATCH_STATUSES = ['DRAFT', 'AWAITING_CONSENT', 'READY_FOR_PAYMENT', 'PENDING_PAYMENT', 'CONFIRMED', 'EXPIRED', 'CANCELLED'] as const

interface StoredBatchItem extends CompanyBatchItemInput { amountPaise: number }
interface StoredBatch {
  id: string; editionId: string; companyId: string; companyNameSnapshot: string; createdByUid: string
  registrationMode?: 'HR_ROSTER'; status: CompanyBatchStatus; items: StoredBatchItem[]; itemCount: number; totalAmountPaise: number; currency: 'INR'
  paymentOrderId: string | null; idempotencyKey: string; fingerprint: string; registrationIds: string[]
  consentRequiredCount: number; consentAcceptedCount: number; consentDeclinedCount: number; failureReason: string | null
  submittedAt: Timestamp | null; readyAt: Timestamp | null; createdAt: Timestamp; updatedAt: Timestamp; expiresAt: Timestamp | null
}

function invalid(message: string): never { throw new HttpsError('invalid-argument', message) }
function identifier(value: unknown, label: string) { if (typeof value !== 'string') invalid(`${label} is required.`); const error = validateFirebaseIdentifier(value, label); if (error) invalid(error); return value }
function exact(data: Record<string, unknown>, fields: readonly string[]) { if (Object.keys(data).length !== fields.length || !fields.every((field) => field in data)) invalid(`Request data must contain only ${fields.join(', ')}.`) }
function later(now: Timestamp, milliseconds: number) { return Timestamp.fromMillis(now.toMillis() + milliseconds) }

function parseBatch(snapshot: DocumentSnapshot, editionId: string, companyId: string, batchId = snapshot.id): StoredBatch {
  if (!snapshot.exists) throw new HttpsError('not-found', 'Company batch was not found.')
  const data = snapshot.data() as DocumentData
  if (data.id !== batchId || data.editionId !== editionId || data.companyId !== companyId || !BATCH_STATUSES.includes(data.status)
    || typeof data.companyNameSnapshot !== 'string' || !data.companyNameSnapshot.trim() || typeof data.createdByUid !== 'string'
    || !Array.isArray(data.items) || data.items.length !== data.itemCount || !Number.isSafeInteger(data.totalAmountPaise) || data.totalAmountPaise < 0
    || data.currency !== 'INR' || !Array.isArray(data.registrationIds) || !Number.isSafeInteger(data.consentRequiredCount)
    || !Number.isSafeInteger(data.consentAcceptedCount) || !Number.isSafeInteger(data.consentDeclinedCount)
    || !(data.createdAt instanceof Timestamp) || !(data.updatedAt instanceof Timestamp)
    || (data.submittedAt !== null && !(data.submittedAt instanceof Timestamp)) || (data.readyAt !== null && !(data.readyAt instanceof Timestamp))
    || (data.expiresAt !== null && !(data.expiresAt instanceof Timestamp))) throw new HttpsError('failed-precondition', 'Company batch data is invalid.')
  const items = data.items as StoredBatchItem[]
  if (items.some((item) => !isRecord(item) || typeof item.eventId !== 'string' || !Array.isArray(item.participantUserIds) || item.participantUserIds.some((uid) => typeof uid !== 'string') || !Number.isSafeInteger(item.amountPaise) || item.amountPaise < 0)) throw new HttpsError('failed-precondition', 'Company batch items are invalid.')
  return data as StoredBatch
}

function consentRef(database: Firestore, editionId: string, registrationId: string, userId: string) {
  return database.doc(`editions/${editionId}/eventRegistrationConsents/${stableKey(registrationId, userId)}`)
}

function parseConsent(
  snapshot: DocumentSnapshot,
  editionId: string,
  registrationId: string,
  userId: string,
  batchId: string,
  companyId: string,
) {
  if (!snapshot.exists) throw new HttpsError('failed-precondition', 'Registration consent state is missing.')
  const data = snapshot.data() as DocumentData
  if (!hasExactFields(data, CONSENT_FIELDS) || data.id !== snapshot.id || data.editionId !== editionId || data.registrationId !== registrationId || data.userId !== userId
    || data.batchId !== batchId || data.companyId !== companyId
    || !['PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED', 'EXPIRED'].includes(data.status)
    || !(data.createdAt instanceof Timestamp) || !(data.updatedAt instanceof Timestamp) || !(data.expiresAt instanceof Timestamp)
    || (data.respondedAt !== null && !(data.respondedAt instanceof Timestamp))) throw new HttpsError('failed-precondition', 'Registration consent state is invalid.')
  return data
}

function batchResult(batch: StoredBatch) {
  return { editionId: batch.editionId, companyId: batch.companyId, batchId: batch.id, status: batch.status, registrationIds: batch.registrationIds, consentRequiredCount: batch.consentRequiredCount, consentAcceptedCount: batch.consentAcceptedCount, totalAmountPaise: batch.totalAmountPaise, currency: batch.currency, expiresAt: batch.expiresAt?.toDate().toISOString() ?? null }
}

function registrationDocument(contract: EventRegistrationContract, now: Timestamp) {
  return { ...contract, expiresAt: contract.expiresAt ? Timestamp.fromDate(contract.expiresAt) : null, cancelledAt: null, createdAt: now, updatedAt: now }
}

function increment(map: Map<string, number>, key: string) { map.set(key, (map.get(key) ?? 0) + 1) }

export function submitCompanyBatchHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>) => {
    const uid = requireAuthenticatedUid(request)
    if (!isRecord(request.data)) invalid('Edition, company and batch are required.')
    exact(request.data, ['editionId', 'companyId', 'batchId'])
    const editionId = identifier(request.data.editionId, 'Edition ID'); const companyId = identifier(request.data.companyId, 'Company ID'); const batchId = identifier(request.data.batchId, 'Batch ID')
    try {
      const batchRef = database.doc(`editions/${editionId}/companyBatches/${batchId}`)
      return await database.runTransaction(async (transaction) => {
        const authority = await requireCompanyAuthority(transaction, database, editionId, companyId, uid)
        const [editionSnapshot, batchSnapshot] = await Promise.all([transaction.get(database.doc(`editions/${editionId}`)), transaction.get(batchRef)])
        requireCompanyPortalEdition(editionSnapshot, editionId)
        const batch = parseBatch(batchSnapshot, editionId, companyId, batchId)
        if (batch.createdByUid !== uid) throw new HttpsError('permission-denied', 'Only the batch creator may submit this draft.')
        if (batch.status !== 'DRAFT') return batchResult(batch)
        const sizeError = validateCompanyBatchSubmissionSize(batch.items); if (sizeError) throw new HttpsError('resource-exhausted', sizeError)
        const pairKeys = new Set<string>()
        for (const item of batch.items) for (const participantId of item.participantUserIds) { const key = `${item.eventId}\u0000${participantId}`; if (pairKeys.has(key)) throw new HttpsError('failed-precondition', 'A participant may appear only once per event in a batch.'); pairKeys.add(key) }
        const now = Timestamp.now(); const consentExpiry = later(now, CONSENT_HOURS * 60 * 60_000)
        const registrationIds = batch.items.map((_, index) => stableKey(batchId, String(index)))
        const eventRefs = batch.items.map((item) => database.doc(`editions/${editionId}/events/${item.eventId}`))
        const participantPairs = batch.items.flatMap((item) => item.participantUserIds.map((userId) => ({ eventId: item.eventId, userId })))
        const eventSnapshots = await Promise.all(eventRefs.map((ref) => transaction.get(ref)))
        const participantSnapshots = await Promise.all(participantPairs.map(async ({ eventId, userId }) => ({
          eventId, userId,
          associate: await transaction.get(database.doc(`editions/${editionId}/companyAccounts/${companyId}/associates/${userId}`)),
          membership: await transaction.get(database.doc(`editions/${editionId}/memberships/${userId}`)),
          user: await transaction.get(database.doc(`users/${userId}`)),
          counter: await transaction.get(participantCounterRef(database, editionId, eventId, userId)),
        })))
        const registrationRefs = registrationIds.map((id) => database.doc(`editions/${editionId}/eventRegistrations/${id}`))
        const registrationSnapshots = await Promise.all(registrationRefs.map((ref) => transaction.get(ref)))
        const consentRefs = batch.items.flatMap((item, index) => item.participantUserIds.map((userId) => consentRef(database, editionId, registrationIds[index], userId)))
        const consentSnapshots = await Promise.all(consentRefs.map((ref) => transaction.get(ref)))
        if (registrationSnapshots.some((snapshot) => snapshot.exists) || consentSnapshots.some((snapshot) => snapshot.exists)) throw new HttpsError('failed-precondition', 'Batch registration state already exists.')
        let cursor = 0; let total = 0
        const contracts: EventRegistrationContract[] = []
        const models: Awaited<ReturnType<typeof readRequiredModel>>[] = []
        for (const [index, item] of batch.items.entries()) {
          const event = requireRegistrationEvent(eventSnapshots[index], editionId, item.eventId, now.toDate())
          await requireTestAccess(database, editionId, item.participantUserIds, transaction)
          await requireMappedHrIdentity(database,transaction,editionId,item.participantUserIds)
          await requireGenderEligibility(database, event, editionId, item.participantUserIds, transaction)
          models.push(await readRequiredModel(database, event, item.participantUserIds[0], companyId, transaction))
          if ((event.type === 'INDIVIDUAL' && item.participantUserIds.length !== 1) || item.participantUserIds.length < event.minParticipants || (event.maxParticipants !== null && item.participantUserIds.length > event.maxParticipants)) throw new HttpsError('failed-precondition', 'Participant count does not match the event.')
          const members = participantSnapshots.slice(cursor, cursor + item.participantUserIds.length); cursor += item.participantUserIds.length
          const memberships = members.map((member) => { if (!member.associate.exists || member.associate.data()?.status !== 'VERIFIED') throw new HttpsError('failed-precondition', 'Every participant must remain a verified company associate.'); requireEligibleGlobalUser(member.user, member.userId); const membership = requireMembership(member.membership, editionId, member.userId); if (membership.companyId !== companyId) throw new HttpsError('failed-precondition', 'Every participant must belong to this company.'); const counter = readCounter(member.counter, { editionId, eventId: item.eventId, userId: member.userId }); if (event.maxEntriesPerParticipant !== null && counter.heldEntries >= event.maxEntriesPerParticipant) throw new HttpsError('resource-exhausted', 'A participant event-entry limit has been reached.'); return membership })
          if (item.amountPaise !== event.feeAmountPaise) throw new HttpsError('failed-precondition', 'Event pricing changed. Revalidate the draft batch.')
          total += event.feeAmountPaise
          contracts.push({ id: registrationIds[index], editionId, eventId: item.eventId, eventCodeSnapshot: event.code, eventNameSnapshot: event.name, type: event.type, participantIds: item.participantUserIds, participantTarangIds: memberships.map((membership) => membership.tarangId), confirmedParticipantIds: [], pendingParticipantIds: item.participantUserIds, initiatorUserId: uid, companyId, companyNameSnapshot: authority.company.name, origin: 'COMPANY', paymentResponsibility: { type: 'COMPANY', userId: null, companyId, batchId }, paymentOrderId: null, amountPaise: event.feeAmountPaise, currency: 'INR', status: 'PENDING_MEMBER_CONFIRMATION', paymentStatus: 'NOT_STARTED', idempotencyKey: `company:${batchId}:${index}`, expiresAt: consentExpiry.toDate(), cancelledAt: null, cancelledByUid: null })
        }
        if (total !== batch.totalAmountPaise) throw new HttpsError('failed-precondition', 'Batch pricing changed. Revalidate the draft batch.')
        const soloAdditions = new Map<string, number>()
        for (const contract of contracts) if (contract.type === 'INDIVIDUAL') increment(soloAdditions, contract.participantIds[0])
        await reserveSoloSlots(database, transaction, editionId, soloAdditions)
        for (const [index, contract] of contracts.entries()) {
          transaction.create(registrationRefs[index], registrationDocument(contract, now))
          const model = models[index]
          if (model) transaction.create(modelAssignmentRef(database, editionId, contract.id), { editionId, eventId: contract.eventId, registrationId: contract.id, competitorUid: contract.participantIds[0], ...model, createdAt: now })
        }
        let consentIndex = 0
        for (const contract of contracts) for (const userId of contract.participantIds) { const ref = consentRefs[consentIndex++]; transaction.create(ref, { id: ref.id, editionId, registrationId: contract.id, batchId, companyId, userId, status: 'PENDING', createdAt: now, updatedAt: now, expiresAt: consentExpiry, respondedAt: null }) }
        for (const item of participantSnapshots) { const current = readCounter(item.counter, { editionId, eventId: item.eventId, userId: item.userId }); writeCounter(transaction, item.counter.ref, { editionId, eventId: item.eventId, userId: item.userId }, { heldEntries: current.heldEntries + 1, confirmedEntries: current.confirmedEntries }, now) }
        transaction.update(batchRef, { status: 'AWAITING_CONSENT', registrationIds, consentRequiredCount: consentRefs.length, consentAcceptedCount: 0, consentDeclinedCount: 0, failureReason: null, submittedAt: now, updatedAt: now, expiresAt: consentExpiry })
        return { editionId, companyId, batchId, status: 'AWAITING_CONSENT' as const, registrationIds, consentRequiredCount: consentRefs.length, consentAcceptedCount: 0, totalAmountPaise: total, currency: 'INR' as const, expiresAt: consentExpiry.toDate().toISOString() }
      })
    } catch (error) { throwSanitizedCallableError(error, 'Unable to submit company batch.') }
  }
}

async function cancelAwaitingBatch(database: Firestore, transaction: Transaction, batch: StoredBatch, declinedRegistrationId: string, declinedUid: string, now: Timestamp) {
  const registrationRefs = batch.registrationIds.map((id) => database.doc(`editions/${batch.editionId}/eventRegistrations/${id}`))
  const registrationSnapshots = await Promise.all(registrationRefs.map((ref) => transaction.get(ref)))
  const registrations = registrationSnapshots.map((snapshot) => parseRegistration(snapshot, batch.editionId).contract)
  const consentPairs = registrations.flatMap((registration) => registration.participantIds.map((userId) => ({ registration, userId, ref: consentRef(database, batch.editionId, registration.id, userId) })))
  const consentSnapshots = await Promise.all(consentPairs.map((item) => transaction.get(item.ref)))
  const counterPairs = registrations.flatMap((registration) => registration.participantIds.map((userId) => ({ registration, userId, ref: participantCounterRef(database, batch.editionId, registration.eventId, userId) })))
  const counterSnapshots = await Promise.all(counterPairs.map((item) => transaction.get(item.ref)))
  consentSnapshots.forEach((snapshot, index) => parseConsent(snapshot, batch.editionId, consentPairs[index].registration.id, consentPairs[index].userId, batch.id, batch.companyId))
  registrations.forEach((registration) => { if (registration.status !== 'PENDING_MEMBER_CONFIRMATION' || registration.paymentResponsibility.batchId !== batch.id) throw new HttpsError('failed-precondition', 'Batch registration state is inconsistent.') })
  counterPairs.forEach((item, index) => { const current = readCounter(counterSnapshots[index], { editionId: batch.editionId, eventId: item.registration.eventId, userId: item.userId }); writeCounter(transaction, item.ref, { editionId: batch.editionId, eventId: item.registration.eventId, userId: item.userId }, { heldEntries: current.heldEntries - 1, confirmedEntries: current.confirmedEntries }, now) })
  registrationRefs.forEach((ref) => transaction.update(ref, { status: 'DECLINED', pendingParticipantIds: [], expiresAt: null, updatedAt: now }))
  consentPairs.forEach((item, index) => { const consent = consentSnapshots[index].data() as DocumentData; const declined = item.registration.id === declinedRegistrationId && item.userId === declinedUid; if (declined) transaction.update(item.ref, { status: 'DECLINED', respondedAt: now, updatedAt: now }); else if (consent.status === 'PENDING') transaction.update(item.ref, { status: 'CANCELLED', updatedAt: now }) })
  transaction.update(database.doc(`editions/${batch.editionId}/companyBatches/${batch.id}`), { status: 'CANCELLED', consentDeclinedCount: batch.consentDeclinedCount + 1, failureReason: 'CONSENT_DECLINED', expiresAt: null, updatedAt: now })
}

async function finalizeConsentedBatch(database: Firestore, transaction: Transaction, batch: StoredBatch, currentRegistrationId: string, currentUid: string, now: Timestamp) {
  await requireCompanyAuthority(transaction, database, batch.editionId, batch.companyId, batch.createdByUid)
  const editionSnapshot = await transaction.get(database.doc(`editions/${batch.editionId}`)); requireEligibleEdition(editionSnapshot, batch.editionId)
  const registrationRefs = batch.registrationIds.map((id) => database.doc(`editions/${batch.editionId}/eventRegistrations/${id}`))
  const registrationSnapshots = await Promise.all(registrationRefs.map((ref) => transaction.get(ref)))
  const registrations = registrationSnapshots.map((snapshot) => parseRegistration(snapshot, batch.editionId).contract)
  const eventRefs = registrations.map((registration) => database.doc(`editions/${batch.editionId}/events/${registration.eventId}`))
  const eventSnapshots = await Promise.all(eventRefs.map((ref) => transaction.get(ref)))
  const participantPairs = registrations.flatMap((registration) => registration.participantIds.map((userId) => ({ registration, userId })))
  const participantData = await Promise.all(participantPairs.map(async ({ registration, userId }) => ({ registration, userId, user: await transaction.get(database.doc(`users/${userId}`)), membership: await transaction.get(database.doc(`editions/${batch.editionId}/memberships/${userId}`)), associate: await transaction.get(database.doc(`editions/${batch.editionId}/companyAccounts/${batch.companyId}/associates/${userId}`)), counter: await transaction.get(participantCounterRef(database, batch.editionId, registration.eventId, userId)), consent: await transaction.get(consentRef(database, batch.editionId, registration.id, userId)) })))
  const aggregateKeys = [...new Set(registrations.map((registration) => registration.eventId))]
  const aggregateSnapshots = await Promise.all(aggregateKeys.map(async (eventId) => ({ eventId, aggregate: await transaction.get(eventCounterRef(database, batch.editionId, eventId)), company: await transaction.get(companyCounterRef(database, batch.editionId, eventId, batch.companyId)) })))
  const eventIncrements = new Map<string, number>(); let total = 0
  registrations.forEach((registration, index) => {
    if (registration.status !== 'PENDING_MEMBER_CONFIRMATION' || registration.paymentResponsibility.batchId !== batch.id) throw new HttpsError('failed-precondition', 'Batch registration state is inconsistent.')
    const event = requireRegistrationEvent(eventSnapshots[index], batch.editionId, registration.eventId, now.toDate(), registration.type); if (event.feeAmountPaise !== registration.amountPaise) throw new HttpsError('failed-precondition', 'Event pricing changed before consent completed.')
    total += event.feeAmountPaise; increment(eventIncrements, registration.eventId)
  })
  if (total !== batch.totalAmountPaise) throw new HttpsError('failed-precondition', 'Batch total changed before consent completed.')
  for (const item of participantData) {
    await requireTestAccess(database, batch.editionId, [item.userId], transaction)
    requireEligibleGlobalUser(item.user, item.userId)
    const membership = requireMembership(item.membership, batch.editionId, item.userId)
    if (membership.companyId !== batch.companyId || !item.associate.exists || item.associate.data()?.status !== 'VERIFIED') throw new HttpsError('failed-precondition', 'A participant is no longer eligible for this company batch.')
    const consent = parseConsent(item.consent, batch.editionId, item.registration.id, item.userId, batch.id, batch.companyId)
    const eventIndex = registrations.findIndex((registration) => registration.eventId === item.registration.eventId)
    const event = requireRegistrationEvent(eventSnapshots[eventIndex], batch.editionId, item.registration.eventId, now.toDate())
    await requireMappedHrIdentity(database,transaction,batch.editionId,[item.userId])
    await requireGenderEligibility(database, event, batch.editionId, [item.userId], transaction)
    if (event.modelRequired) {
      const model = await readRequiredModel(database, event, item.userId, batch.companyId, transaction)
      const assignment = (await transaction.get(modelAssignmentRef(database, batch.editionId, item.registration.id))).data()
      if (!model || !assignment || assignment.modelUid !== model.modelUid || assignment.competitorUid !== item.userId || assignment.editionId !== batch.editionId || assignment.eventId !== event.id || assignment.registrationId !== item.registration.id) throw new HttpsError('failed-precondition', 'Model consent changed; submit a new batch.')
    }
    const counter = readCounter(item.counter, { editionId: batch.editionId, eventId: item.registration.eventId, userId: item.userId })
    if (event.maxEntriesPerParticipant !== null && counter.heldEntries > event.maxEntriesPerParticipant) throw new HttpsError('resource-exhausted', 'A participant event-entry limit has been reached.')
    const isCurrent = item.registration.id === currentRegistrationId && item.userId === currentUid
    if (consent.status !== 'ACCEPTED' && !(isCurrent && consent.status === 'PENDING')) throw new HttpsError('failed-precondition', 'Every participant must accept before checkout.')
  }
  for (const item of aggregateSnapshots) { const eventIndex = registrations.findIndex((registration) => registration.eventId === item.eventId); const event = requireRegistrationEvent(eventSnapshots[eventIndex], batch.editionId, item.eventId, now.toDate()); const incrementBy = eventIncrements.get(item.eventId) ?? 0; const aggregate = readCounter(item.aggregate, { editionId: batch.editionId, eventId: item.eventId }); const company = readCounter(item.company, { editionId: batch.editionId, eventId: item.eventId, companyId: batch.companyId }); if (event.capacity !== null && aggregate.heldEntries + incrementBy > event.capacity) throw new HttpsError('resource-exhausted', 'An event has insufficient capacity for this batch.'); if (event.maxEntriesPerCompany !== null && company.heldEntries + incrementBy > event.maxEntriesPerCompany) throw new HttpsError('resource-exhausted', 'A company event-entry limit has been reached.') }
  await requireSharedCompanyQuota(database, transaction, batch.editionId, batch.companyId, eventIncrements)
  const paid = total > 0; const paymentExpiry = paid ? later(now, PAYMENT_RESERVATION_MINUTES * 60_000) : null
  participantData.forEach((item) => { const current = readCounter(item.counter, { editionId: batch.editionId, eventId: item.registration.eventId, userId: item.userId }); writeCounter(transaction, item.counter.ref, { editionId: batch.editionId, eventId: item.registration.eventId, userId: item.userId }, { heldEntries: current.heldEntries, confirmedEntries: current.confirmedEntries + (paid ? 0 : 1) }, now) })
  aggregateSnapshots.forEach((item) => { const incrementBy = eventIncrements.get(item.eventId) ?? 0; const aggregate = readCounter(item.aggregate, { editionId: batch.editionId, eventId: item.eventId }); const company = readCounter(item.company, { editionId: batch.editionId, eventId: item.eventId, companyId: batch.companyId }); writeCounter(transaction, item.aggregate.ref, { editionId: batch.editionId, eventId: item.eventId }, { heldEntries: aggregate.heldEntries + incrementBy, confirmedEntries: aggregate.confirmedEntries + (paid ? 0 : incrementBy) }, now); writeCounter(transaction, item.company.ref, { editionId: batch.editionId, eventId: item.eventId, companyId: batch.companyId }, { heldEntries: company.heldEntries + incrementBy, confirmedEntries: company.confirmedEntries + (paid ? 0 : incrementBy) }, now) })
  registrationRefs.forEach((ref, index) => transaction.update(ref, { status: paid ? 'PENDING_PAYMENT' : 'CONFIRMED', paymentStatus: paid ? 'PENDING' : 'NOT_REQUIRED', confirmedParticipantIds: registrations[index].participantIds, pendingParticipantIds: [], expiresAt: paymentExpiry, updatedAt: now }))
  transaction.update(database.doc(`editions/${batch.editionId}/companyBatches/${batch.id}`), { status: paid ? 'READY_FOR_PAYMENT' : 'CONFIRMED', consentAcceptedCount: batch.consentRequiredCount, readyAt: now, expiresAt: paymentExpiry, updatedAt: now })
  return { paid, paymentExpiry }
}

export function respondToCompanyRegistrationConsentHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>) => {
    const uid = requireAuthenticatedUid(request); if (!isRecord(request.data)) invalid('Edition, registration and decision are required.'); exact(request.data, ['editionId', 'registrationId', 'decision'])
    const editionId = identifier(request.data.editionId, 'Edition ID'); const registrationId = identifier(request.data.registrationId, 'Registration ID'); if (!['ACCEPT', 'DECLINE'].includes(String(request.data.decision))) invalid('Decision must be ACCEPT or DECLINE.'); const decision = request.data.decision as 'ACCEPT' | 'DECLINE'
    try {
      const registrationRef = database.doc(`editions/${editionId}/eventRegistrations/${registrationId}`); const ownConsentRef = consentRef(database, editionId, registrationId, uid)
      return await database.runTransaction(async (transaction) => {
        const [registrationSnapshot, consentSnapshot, userSnapshot, membershipSnapshot] = await Promise.all([transaction.get(registrationRef), transaction.get(ownConsentRef), transaction.get(database.doc(`users/${uid}`)), transaction.get(database.doc(`editions/${editionId}/memberships/${uid}`))])
        const parsed = parseRegistration(registrationSnapshot, editionId, registrationId); const registration = parsed.contract
        if (registration.origin !== 'COMPANY' || !registration.participantIds.includes(uid) || !registration.paymentResponsibility.batchId) throw new HttpsError('permission-denied', 'This company registration consent is not available to this account.')
        await requireTestAccess(database, editionId, [uid], transaction)
        requireEligibleGlobalUser(userSnapshot, uid); const membership = requireMembership(membershipSnapshot, editionId, uid); if (membership.companyId !== registration.companyId) throw new HttpsError('failed-precondition', 'Your edition company no longer matches this registration.')
        const batchId = registration.paymentResponsibility.batchId
        const consent = parseConsent(consentSnapshot, editionId, registrationId, uid, batchId, registration.companyId); const batchRef = database.doc(`editions/${editionId}/companyBatches/${batchId}`); const batchSnapshot = await transaction.get(batchRef); const batch = parseBatch(batchSnapshot, editionId, registration.companyId, batchId)
        if (consent.status === (decision === 'ACCEPT' ? 'ACCEPTED' : 'DECLINED')) return sanitizedRegistration(registration, parsed.createdAt.toDate(), parsed.updatedAt.toDate())
        if (batch.status !== 'AWAITING_CONSENT' || registration.status !== 'PENDING_MEMBER_CONFIRMATION' || consent.status !== 'PENDING') throw new HttpsError('failed-precondition', 'This consent request is no longer pending.')
        const now = Timestamp.now(); if (consent.expiresAt.toMillis() <= now.toMillis()) throw new HttpsError('deadline-exceeded', 'This consent request has expired.')
        if (decision === 'DECLINE') { await cancelAwaitingBatch(database, transaction, batch, registrationId, uid, now); return sanitizedRegistration({ ...registration, status: 'DECLINED', pendingParticipantIds: [], expiresAt: null }, parsed.createdAt.toDate(), now.toDate()) }
        const nextConfirmed = [...registration.confirmedParticipantIds, uid]; const nextPending = registration.pendingParticipantIds.filter((participantId) => participantId !== uid); const acceptedCount = batch.consentAcceptedCount + 1; const last = acceptedCount === batch.consentRequiredCount
        if (acceptedCount > batch.consentRequiredCount) throw new HttpsError('failed-precondition', 'Batch consent counters are invalid.')
        if (last) await finalizeConsentedBatch(database, transaction, batch, registrationId, uid, now)
        else { transaction.update(registrationRef, { confirmedParticipantIds: nextConfirmed, pendingParticipantIds: nextPending, updatedAt: now }); transaction.update(batchRef, { consentAcceptedCount: acceptedCount, updatedAt: now }) }
        transaction.update(ownConsentRef, { status: 'ACCEPTED', respondedAt: now, updatedAt: now })
        const updated = { ...registration, confirmedParticipantIds: last ? registration.participantIds : nextConfirmed, pendingParticipantIds: last ? [] : nextPending, status: last ? (batch.totalAmountPaise > 0 ? 'PENDING_PAYMENT' as const : 'CONFIRMED' as const) : registration.status, paymentStatus: last ? (batch.totalAmountPaise > 0 ? 'PENDING' as const : 'NOT_REQUIRED' as const) : registration.paymentStatus, expiresAt: last ? (batch.totalAmountPaise > 0 ? later(now, PAYMENT_RESERVATION_MINUTES * 60_000).toDate() : null) : registration.expiresAt }
        return sanitizedRegistration(updated, parsed.createdAt.toDate(), now.toDate())
      })
    } catch (error) { throwSanitizedCallableError(error, 'Unable to respond to company registration consent.') }
  }
}

export function prepareCompanyBatchCheckoutHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>) => {
    const uid = requireAuthenticatedUid(request); if (!isRecord(request.data)) invalid('Edition, company and batch are required.'); exact(request.data, ['editionId', 'companyId', 'batchId'])
    const editionId = identifier(request.data.editionId, 'Edition ID'); const companyId = identifier(request.data.companyId, 'Company ID'); const batchId = identifier(request.data.batchId, 'Batch ID')
    try { return await database.runTransaction(async (transaction) => { await requireCompanyAuthority(transaction, database, editionId, companyId, uid); const snapshot = await transaction.get(database.doc(`editions/${editionId}/companyBatches/${batchId}`)); const batch = parseBatch(snapshot, editionId, companyId, batchId); if (batch.status !== 'READY_FOR_PAYMENT' || !batch.expiresAt || batch.expiresAt.toMillis() <= Date.now()) throw new HttpsError('failed-precondition', 'This batch is not ready for checkout.'); return { ...batchResult(batch), paymentResponsibility: { type: 'COMPANY' as const, companyId, batchId }, paymentOrderId: null } }) }
    catch (error) { throwSanitizedCallableError(error, 'Unable to prepare company checkout.') }
  }
}

export function createExpireCompanyBatchesHandler(database: Firestore) {
  return async () => {
    const now = Timestamp.now(); const due = await database.collectionGroup('companyBatches').where('expiresAt', '<=', now).limit(EXPIRY_BATCH_SIZE).get(); let expired = 0
    for (const candidate of due.docs) {
      const changed = await database.runTransaction(async (transaction) => {
        const current = await transaction.get(candidate.ref); const editionId = candidate.ref.parent.parent?.id; if (!editionId || !current.exists) return false
        const data = current.data() as DocumentData; const batch = parseBatch(current, editionId, data.companyId, current.id); if (!['AWAITING_CONSENT', 'READY_FOR_PAYMENT'].includes(batch.status) || !batch.expiresAt || batch.expiresAt.toMillis() > now.toMillis()) return false
        const registrationRefs = batch.registrationIds.map((id) => database.doc(`editions/${editionId}/eventRegistrations/${id}`)); const registrationSnapshots = await Promise.all(registrationRefs.map((ref) => transaction.get(ref))); const registrations = registrationSnapshots.map((snapshot) => parseRegistration(snapshot, editionId).contract)
        const consentPairs = batch.registrationMode === 'HR_ROSTER' ? [] : registrations.flatMap((registration) => registration.participantIds.map((userId) => ({ registration, userId, ref: consentRef(database, editionId, registration.id, userId) }))); const consentSnapshots = await Promise.all(consentPairs.map((item) => transaction.get(item.ref)))
        const participantPairs = registrations.flatMap((registration) => registration.participantIds.map((userId) => ({ registration, userId, ref: participantCounterRef(database, editionId, registration.eventId, userId) }))); const participantSnapshots = await Promise.all(participantPairs.map((item) => transaction.get(item.ref)))
        const eventIds = [...new Set(registrations.map((registration) => registration.eventId))]; const eventCounters = await Promise.all(eventIds.map(async (eventId) => ({ eventId, aggregate: await transaction.get(eventCounterRef(database, editionId, eventId)), company: await transaction.get(companyCounterRef(database, editionId, eventId, batch.companyId)) })))
        consentSnapshots.forEach((snapshot, index) => parseConsent(snapshot, editionId, consentPairs[index].registration.id, consentPairs[index].userId, batch.id, batch.companyId))
        participantPairs.forEach((item, index) => { const counter = readCounter(participantSnapshots[index], { editionId, eventId: item.registration.eventId, userId: item.userId }); writeCounter(transaction, item.ref, { editionId, eventId: item.registration.eventId, userId: item.userId }, { heldEntries: counter.heldEntries - 1, confirmedEntries: counter.confirmedEntries }, now) })
        if (batch.status === 'READY_FOR_PAYMENT') for (const item of eventCounters) { const count = registrations.filter((registration) => registration.eventId === item.eventId).length; const aggregate = readCounter(item.aggregate, { editionId, eventId: item.eventId }); const company = readCounter(item.company, { editionId, eventId: item.eventId, companyId: batch.companyId }); writeCounter(transaction, item.aggregate.ref, { editionId, eventId: item.eventId }, { heldEntries: aggregate.heldEntries - count, confirmedEntries: aggregate.confirmedEntries }, now); writeCounter(transaction, item.company.ref, { editionId, eventId: item.eventId, companyId: batch.companyId }, { heldEntries: company.heldEntries - count, confirmedEntries: company.confirmedEntries }, now) }
        registrationRefs.forEach((ref, index) => transaction.update(ref, { status: 'EXPIRED', paymentStatus: registrations[index].paymentStatus === 'PENDING' ? 'EXPIRED' : registrations[index].paymentStatus, pendingParticipantIds: [], expiresAt: null, updatedAt: now }))
        consentPairs.forEach((item, index) => { if (consentSnapshots[index].data()?.status === 'PENDING') transaction.update(item.ref, { status: 'EXPIRED', updatedAt: now }) })
        transaction.update(candidate.ref, { status: 'EXPIRED', failureReason: batch.status === 'AWAITING_CONSENT' ? 'CONSENT_EXPIRED' : 'PAYMENT_EXPIRED', expiresAt: null, updatedAt: now }); return true
      })
      if (changed) expired += 1
    }
    return { inspected: due.size, expired }
  }
}
