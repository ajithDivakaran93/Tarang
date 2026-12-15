import { FieldValue, Timestamp, type DocumentData, type DocumentSnapshot, type Firestore, type QuerySnapshot } from 'firebase-admin/firestore'
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import { validateFirebaseIdentifier } from '../../src/features/membership/services/membershipValidation'
import { hasEventValidationErrors, validateEventInput } from '../../src/features/events/services/eventValidation'
import { EVENT_MODES, EVENT_TYPES, type FestivalEventInput } from '../../src/features/events/types/event'
import { hasExactFields, isRecord, requireAdminUid, throwSanitizedCallableError } from './backendValidation'

const EVENT_FIELDS = [
  'id', 'editionId', 'name', 'code', 'category', 'type', 'mode', 'description', 'rules', 'eligibility',
  'minParticipants', 'maxParticipants', 'maxEntriesPerParticipant', 'maxEntriesPerCompany', 'capacity',
  'feeAmountPaise', 'currency', 'registrationOpenAt', 'registrationCloseAt', 'startsAt', 'endsAt', 'venue',
  'judgingCriteria', 'prizes', 'status', 'publishedAt', 'createdAt', 'updatedAt',
] as const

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

function nullableDate(value: unknown, label: string) {
  if (value === null) return null
  if (typeof value !== 'string') invalid(`${label} must be an ISO date-time or null.`)
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString() !== value) invalid(`${label} is invalid.`)
  return parsed
}

function parseEventInput(value: unknown): FestivalEventInput {
  if (!isRecord(value)) invalid('Event details are required.')
  const fields = [
    'name', 'code', 'category', 'type', 'mode', 'description', 'rules', 'eligibility', 'minParticipants',
    'maxParticipants', 'maxEntriesPerParticipant', 'maxEntriesPerCompany', 'capacity', 'feeAmountPaise',
    'registrationOpenAt', 'registrationCloseAt', 'startsAt', 'endsAt', 'venue', 'judgingCriteria', 'prizes',
  ] as const
  exact(value, fields)
  if (
    typeof value.name !== 'string' || typeof value.code !== 'string' || typeof value.category !== 'string'
    || typeof value.description !== 'string' || typeof value.rules !== 'string' || typeof value.eligibility !== 'string'
    || typeof value.venue !== 'string' || !EVENT_TYPES.includes(value.type as never) || !EVENT_MODES.includes(value.mode as never)
    || typeof value.minParticipants !== 'number' || typeof value.maxParticipants !== 'number'
    || typeof value.maxEntriesPerParticipant !== 'number' || (value.maxEntriesPerCompany !== null && typeof value.maxEntriesPerCompany !== 'number')
    || (value.capacity !== null && typeof value.capacity !== 'number') || typeof value.feeAmountPaise !== 'number'
    || !Array.isArray(value.judgingCriteria) || value.judgingCriteria.some((item) => typeof item !== 'string')
    || !Array.isArray(value.prizes)
  ) invalid('Event details have invalid field types.')
  const prizes = value.prizes.map((prize) => {
    if (!isRecord(prize)) invalid('Prize configuration is invalid.')
    exact(prize, ['position', 'label', 'points'])
    if (typeof prize.position !== 'number' || typeof prize.label !== 'string' || typeof prize.points !== 'number') invalid('Prize configuration is invalid.')
    return { position: prize.position, label: prize.label.trim(), points: prize.points }
  })
  const input: FestivalEventInput = {
    name: value.name.trim(), code: value.code.trim(), category: value.category.trim(), type: value.type as FestivalEventInput['type'], mode: value.mode as FestivalEventInput['mode'],
    description: value.description.trim(), rules: value.rules.trim(), eligibility: value.eligibility.trim(),
    minParticipants: value.minParticipants, maxParticipants: value.maxParticipants, maxEntriesPerParticipant: value.maxEntriesPerParticipant,
    maxEntriesPerCompany: value.maxEntriesPerCompany, capacity: value.capacity, feeAmountPaise: value.feeAmountPaise,
    registrationOpenAt: nullableDate(value.registrationOpenAt, 'Registration opening'), registrationCloseAt: nullableDate(value.registrationCloseAt, 'Registration closing'),
    startsAt: nullableDate(value.startsAt, 'Event start'), endsAt: nullableDate(value.endsAt, 'Event end'), venue: value.venue.trim(),
    judgingCriteria: (value.judgingCriteria as string[]).map((item) => item.trim()), prizes,
  }
  if (hasEventValidationErrors(validateEventInput(input))) invalid('Event details are invalid.')
  return input
}

function requireConfigurableEdition(snapshot: DocumentSnapshot, editionId: string, publishing = false) {
  if (!snapshot.exists) throw new HttpsError('not-found', 'Edition was not found.')
  const data = snapshot.data() as DocumentData
  if (data.id !== editionId || typeof data.status !== 'string') throw new HttpsError('failed-precondition', 'Edition configuration is invalid.')
  if (publishing ? data.status !== 'CONFIGURATION' : !['DRAFT', 'CONFIGURATION'].includes(data.status)) {
    throw new HttpsError('failed-precondition', publishing ? 'Events may be published only while the edition is in configuration.' : 'Event configuration is locked for this edition lifecycle stage.')
  }
}

function storedData(input: FestivalEventInput) {
  const timestamp = (value: Date | null) => value ? Timestamp.fromDate(value) : null
  return {
    ...input,
    registrationOpenAt: timestamp(input.registrationOpenAt), registrationCloseAt: timestamp(input.registrationCloseAt),
    startsAt: timestamp(input.startsAt), endsAt: timestamp(input.endsAt), currency: 'INR' as const,
  }
}

export function parseStoredEvent(snapshot: DocumentSnapshot, editionId: string, eventId: string) {
  if (!snapshot.exists) throw new HttpsError('not-found', 'Event was not found.')
  const data = snapshot.data() as DocumentData
  if (!hasExactFields(data, EVENT_FIELDS) || data.id !== eventId || data.editionId !== editionId || !['DRAFT', 'PUBLISHED'].includes(data.status) || data.currency !== 'INR') {
    throw new HttpsError('failed-precondition', 'Event configuration is invalid.')
  }
  const input: FestivalEventInput = {
    name: data.name, code: data.code, category: data.category, type: data.type, mode: data.mode, description: data.description,
    rules: data.rules, eligibility: data.eligibility, minParticipants: data.minParticipants, maxParticipants: data.maxParticipants,
    maxEntriesPerParticipant: data.maxEntriesPerParticipant, maxEntriesPerCompany: data.maxEntriesPerCompany, capacity: data.capacity,
    feeAmountPaise: data.feeAmountPaise, registrationOpenAt: data.registrationOpenAt instanceof Timestamp ? data.registrationOpenAt.toDate() : null,
    registrationCloseAt: data.registrationCloseAt instanceof Timestamp ? data.registrationCloseAt.toDate() : null, startsAt: data.startsAt instanceof Timestamp ? data.startsAt.toDate() : null,
    endsAt: data.endsAt instanceof Timestamp ? data.endsAt.toDate() : null, venue: data.venue, judgingCriteria: data.judgingCriteria, prizes: data.prizes,
  }
  if (hasEventValidationErrors(validateEventInput(input, data.status === 'PUBLISHED')) || !(data.createdAt instanceof Timestamp) || !(data.updatedAt instanceof Timestamp) || (data.publishedAt !== null && !(data.publishedAt instanceof Timestamp))) {
    throw new HttpsError('failed-precondition', 'Event configuration is invalid.')
  }
  return { data, input }
}

function requireCodeAvailable(snapshot: DocumentSnapshot, matches: QuerySnapshot, code: string, eventId?: string) {
  if (snapshot.exists && snapshot.data()?.eventId !== eventId) throw new HttpsError('already-exists', 'This event code is already in use in the edition.')
  if (matches.docs.some((item) => item.id !== eventId)) throw new HttpsError('already-exists', 'This event code is already in use in the edition.')
  if (snapshot.exists && (snapshot.data()?.code !== code || snapshot.data()?.editionId !== snapshot.ref.parent.parent?.id)) throw new HttpsError('failed-precondition', 'Event code reservation is invalid.')
}

function requireCodeOwned(snapshot: DocumentSnapshot, matches: QuerySnapshot, editionId: string, code: string, eventId: string) {
  const data = snapshot.data()
  if (
    !snapshot.exists
    || !data
    || !hasExactFields(data, ['editionId', 'code', 'eventId', 'createdAt'])
    || data.editionId !== editionId
    || data.code !== code
    || data.eventId !== eventId
    || !(data.createdAt instanceof Timestamp)
    || matches.size !== 1
    || matches.docs[0].id !== eventId
  ) throw new HttpsError('failed-precondition', 'Event code ownership is inconsistent and requires administrator repair.')
}

export function createEditionEventHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>) => {
    requireAdminUid(request)
    if (!isRecord(request.data)) invalid('Edition and event details are required.')
    exact(request.data, ['editionId', 'event'])
    const editionId = identifier(request.data.editionId, 'Edition ID')
    const input = parseEventInput(request.data.event)
    const eventRef = database.collection(`editions/${editionId}/events`).doc()
    const editionRef = database.doc(`editions/${editionId}`)
    const reservationRef = database.doc(`editions/${editionId}/eventCodeReservations/${input.code}`)
    const matches = database.collection(`editions/${editionId}/events`).where('code', '==', input.code).limit(2)
    try {
      return await database.runTransaction(async (transaction) => {
        const [edition, reservation, matchingEvents] = await Promise.all([transaction.get(editionRef), transaction.get(reservationRef), transaction.get(matches)])
        requireConfigurableEdition(edition, editionId)
        requireCodeAvailable(reservation, matchingEvents, input.code)
        transaction.create(eventRef, { id: eventRef.id, editionId, ...storedData(input), status: 'DRAFT', publishedAt: null, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() })
        transaction.create(reservationRef, { editionId, code: input.code, eventId: eventRef.id, createdAt: FieldValue.serverTimestamp() })
        return { editionId, eventId: eventRef.id }
      })
    } catch (error) { throwSanitizedCallableError(error, 'Unable to create the event.') }
  }
}

export function updateEditionEventHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>) => {
    requireAdminUid(request)
    if (!isRecord(request.data)) invalid('Edition, event ID and details are required.')
    exact(request.data, ['editionId', 'eventId', 'event'])
    const editionId = identifier(request.data.editionId, 'Edition ID'); const eventId = identifier(request.data.eventId, 'Event ID'); const input = parseEventInput(request.data.event)
    const editionRef = database.doc(`editions/${editionId}`); const eventRef = database.doc(`editions/${editionId}/events/${eventId}`)
    const reservationRef = database.doc(`editions/${editionId}/eventCodeReservations/${input.code}`); const matches = database.collection(`editions/${editionId}/events`).where('code', '==', input.code).limit(2)
    try {
      return await database.runTransaction(async (transaction) => {
        const [edition, event, reservation, matchingEvents] = await Promise.all([transaction.get(editionRef), transaction.get(eventRef), transaction.get(reservationRef), transaction.get(matches)])
        requireConfigurableEdition(edition, editionId)
        const existing = parseStoredEvent(event, editionId, eventId)
        if (existing.data.status !== 'DRAFT') throw new HttpsError('failed-precondition', 'Published events are immutable.')
        if (existing.data.code !== input.code) throw new HttpsError('failed-precondition', 'Event code cannot be changed.')
        requireCodeOwned(reservation, matchingEvents, editionId, input.code, eventId)
        transaction.update(eventRef, { ...storedData(input), updatedAt: FieldValue.serverTimestamp() })
        return { editionId, eventId }
      })
    } catch (error) { throwSanitizedCallableError(error, 'Unable to update the event.') }
  }
}

export function publishEditionEventHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>) => {
    requireAdminUid(request)
    if (!isRecord(request.data)) invalid('Edition and event ID are required.')
    exact(request.data, ['editionId', 'eventId'])
    const editionId = identifier(request.data.editionId, 'Edition ID'); const eventId = identifier(request.data.eventId, 'Event ID')
    const editionRef = database.doc(`editions/${editionId}`); const eventRef = database.doc(`editions/${editionId}/events/${eventId}`)
    try {
      return await database.runTransaction(async (transaction) => {
        const [edition, event] = await Promise.all([transaction.get(editionRef), transaction.get(eventRef)])
        requireConfigurableEdition(edition, editionId, true)
        const existing = parseStoredEvent(event, editionId, eventId)
        const reservationRef = database.doc(`editions/${editionId}/eventCodeReservations/${existing.data.code}`)
        const matches = database.collection(`editions/${editionId}/events`).where('code', '==', existing.data.code).limit(2)
        const [reservation, matchingEvents] = await Promise.all([transaction.get(reservationRef), transaction.get(matches)])
        requireCodeOwned(reservation, matchingEvents, editionId, existing.data.code, eventId)
        if (existing.data.status === 'PUBLISHED') return { editionId, eventId }
        const errors = validateEventInput(existing.input, true)
        if (hasEventValidationErrors(errors)) throw new HttpsError('failed-precondition', 'Complete all required event configuration before publication.')
        transaction.update(eventRef, { status: 'PUBLISHED', publishedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() })
        return { editionId, eventId }
      })
    } catch (error) { throwSanitizedCallableError(error, 'Unable to publish the event.') }
  }
}


export function createBulkEventHandler(database: Firestore, preview: boolean) {
  const create = createEditionEventHandler(database)
  return async (request: CallableRequest<unknown>) => {
    requireAdminUid(request)
    if (!isRecord(request.data)) invalid('Edition and rows are required.')
    exact(request.data, ['editionId', 'rows'])
    const editionId = identifier(request.data.editionId, 'Edition ID')
    if (!Array.isArray(request.data.rows) || request.data.rows.length < 1 || request.data.rows.length > 20) invalid('Provide 1–20 events per batch.')
    const editionRef = database.doc(`editions/${editionId}`)
    requireConfigurableEdition(await editionRef.get(), editionId)
    const seen = new Set<string>()
    const results = []
    for (const [index, row] of request.data.rows.entries()) {
      try {
        const input = parseEventInput(row)
        if (seen.has(input.code)) {
          results.push({ index, status: 'DUPLICATE', message: 'Repeated event code in batch.' }); continue
        }
        seen.add(input.code)
        if (preview) {
          const reservation = editionRef.collection('eventCodeReservations').doc(input.code)
          const matches = editionRef.collection('events').where('code', '==', input.code).limit(2)
          await database.runTransaction(async (transaction) => {
            const [edition, reserved, existing] = await Promise.all([transaction.get(editionRef), transaction.get(reservation), transaction.get(matches)])
            requireConfigurableEdition(edition, editionId)
            requireCodeAvailable(reserved, existing, input.code)
          })
          results.push({ index, status: 'READY', message: 'Valid draft; publication requires separate review.' })
        } else {
          await create({ ...request, data: { editionId, event: row } })
          results.push({ index, status: 'CREATED', message: 'Draft created.' })
        }
      } catch (error) {
        const exists = error instanceof HttpsError && error.code === 'already-exists'
        results.push({ index, status: exists ? 'EXISTS' : 'FAILED', message: error instanceof HttpsError ? error.message : 'Unable to process event.' })
      }
    }
    return { results }
  }
}

export function createBulkEventPublishHandler(database: Firestore) {
  const publish = publishEditionEventHandler(database)
  return async (request: CallableRequest<unknown>) => {
    requireAdminUid(request)
    if (!isRecord(request.data)) invalid('Edition and event IDs are required.')
    exact(request.data, ['editionId', 'eventIds'])
    const editionId = identifier(request.data.editionId, 'Edition ID')
    if (!Array.isArray(request.data.eventIds) || request.data.eventIds.length < 1 || request.data.eventIds.length > 20) invalid('Provide 1–20 event IDs per batch.')
    const eventIds = request.data.eventIds.map((id) => identifier(id, 'Event ID'))
    if (new Set(eventIds).size !== eventIds.length) invalid('Event IDs must be unique.')
    const results = []
    for (const eventId of eventIds) {
      try {
        await publish({ ...request, data: { editionId, eventId } })
        results.push({ eventId, status: 'PUBLISHED', message: 'Published.' })
      } catch (error) {
        results.push({ eventId, status: 'FAILED', message: error instanceof HttpsError ? error.message : 'Unable to publish event.' })
      }
    }
    return { results }
  }
}
