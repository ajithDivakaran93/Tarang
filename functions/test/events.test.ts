import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getFirestore, Timestamp, type Firestore } from 'firebase-admin/firestore'
import type { CallableRequest } from 'firebase-functions/v2/https'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createBulkEventPublishHandler, createEditionEventHandler, publishEditionEventHandler, updateEditionEventHandler } from '../src/events'

const PROJECT_ID = 'demo-tarang-phase1c2a'
const EDITION_ID = 'edition-events'
let app: App
let database: Firestore
let createEvent: ReturnType<typeof createEditionEventHandler>
let updateEvent: ReturnType<typeof updateEditionEventHandler>
let publishEvent: ReturnType<typeof publishEditionEventHandler>

function request(uid: string | null, data: unknown, admin = true) {
  return { auth: uid ? { uid, token: admin ? { admin: true } : {} } : undefined, data } as unknown as CallableRequest<unknown>
}

function edition(status = 'CONFIGURATION') {
  const timestamp = Timestamp.fromMillis(1_700_000_000_000)
  return { id: EDITION_ID, name: 'Tarang Edition', code: 'tarang-edition', seasonLabel: null, status, startDate: null, endDate: null, registrationOpenAt: null, registrationCloseAt: null, isPublic: false, isFeatured: false, branding: { title: null, subtitle: null, logoUrl: null }, featureFlags: { companyPortal: false, submissions: false, whatsapp: false, certificates: false, publicLeaderboard: false, qr: false }, createdAt: timestamp, updatedAt: timestamp }
}

function eventInput(code = 'classical-group-dance') {
  return {
    name: 'Classical Group Dance', code, category: 'Dance', type: 'GROUP', mode: 'LIVE', description: 'A live cultural performance.', rules: 'Follow the published time limit.', eligibility: 'Open to edition participants.',
    minParticipants: 4, maxParticipants: 12, maxEntriesPerParticipant: 1, maxEntriesPerCompany: 2, capacity: 30, feeAmountPaise: 150000,
    registrationOpenAt: '2027-01-01T03:30:00.000Z', registrationCloseAt: '2027-01-20T12:30:00.000Z', startsAt: '2027-02-01T04:30:00.000Z', endsAt: '2027-02-01T06:30:00.000Z',
    venue: 'Main stage', judgingCriteria: ['Technique', 'Presentation'], prizes: [{ position: 1, label: 'First', points: 10 }],
  }
}

beforeAll(() => {
  process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080'
  app = initializeApp({ projectId: PROJECT_ID }, `event-tests-${Date.now()}`)
  database = getFirestore(app); createEvent = createEditionEventHandler(database); updateEvent = updateEditionEventHandler(database); publishEvent = publishEditionEventHandler(database)
})

beforeEach(async () => {
  const response = await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`, { method: 'DELETE' })
  if (!response.ok) throw new Error('Unable to clear Firestore Emulator.')
  await database.doc(`editions/${EDITION_ID}`).set(edition())
})

afterAll(async () => deleteApp(app))

describe('edition event administration', () => {
  it('requires authenticated server-issued admin authorization and strict input', async () => {
    await expect(createEvent(request(null, { editionId: EDITION_ID, event: eventInput() }))).rejects.toMatchObject({ code: 'unauthenticated' })
    await expect(createEvent(request('user-a', { editionId: EDITION_ID, event: eventInput() }, false))).rejects.toMatchObject({ code: 'permission-denied' })
    await expect(createEvent(request('admin-a', { editionId: EDITION_ID, event: eventInput(), userId: 'other' }))).rejects.toMatchObject({ code: 'invalid-argument' })
  })

  it('creates an edition-scoped draft and deterministic code reservation atomically', async () => {
    const result = await createEvent(request('admin-a', { editionId: EDITION_ID, event: eventInput() }))
    const [eventSnapshot, reservation] = await Promise.all([
      database.doc(`editions/${EDITION_ID}/events/${result.eventId}`).get(),
      database.doc(`editions/${EDITION_ID}/eventCodeReservations/classical-group-dance`).get(),
    ])
    expect(eventSnapshot.data()).toMatchObject({ id: result.eventId, editionId: EDITION_ID, status: 'DRAFT', currency: 'INR', feeAmountPaise: 150000 })
    expect(reservation.data()).toMatchObject({ editionId: EDITION_ID, eventId: result.eventId, code: 'classical-group-dance' })
  })

  it('prevents concurrent duplicate codes without partial documents', async () => {
    const results = await Promise.allSettled([
      createEvent(request('admin-a', { editionId: EDITION_ID, event: eventInput() })),
      createEvent(request('admin-b', { editionId: EDITION_ID, event: eventInput() })),
    ])
    expect(results.filter((item) => item.status === 'fulfilled')).toHaveLength(1)
    expect(results.filter((item) => item.status === 'rejected')).toHaveLength(1)
    expect((await database.collection(`editions/${EDITION_ID}/events`).get()).size).toBe(1)
  })

  it('permits draft edits but keeps the code immutable', async () => {
    const created = await createEvent(request('admin-a', { editionId: EDITION_ID, event: eventInput() }))
    await updateEvent(request('admin-a', { editionId: EDITION_ID, eventId: created.eventId, event: { ...eventInput(), name: 'Updated Dance' } }))
    expect((await database.doc(`editions/${EDITION_ID}/events/${created.eventId}`).get()).data()?.name).toBe('Updated Dance')
    await expect(updateEvent(request('admin-a', { editionId: EDITION_ID, eventId: created.eventId, event: eventInput('changed-code') }))).rejects.toMatchObject({ code: 'failed-precondition' })
  })

  it('publishes registration-ready events during CONFIGURATION and is idempotent', async () => {
    const created = await createEvent(request('admin-a', { editionId: EDITION_ID, event: eventInput() }))
    await publishEvent(request('admin-a', { editionId: EDITION_ID, eventId: created.eventId }))
    await publishEvent(request('admin-a', { editionId: EDITION_ID, eventId: created.eventId }))
    const snapshot = await database.doc(`editions/${EDITION_ID}/events/${created.eventId}`).get()
    expect(snapshot.data()?.status).toBe('PUBLISHED')
    expect(snapshot.data()?.publishedAt).toBeInstanceOf(Timestamp)
  })

  it('publishes registration-ready drafts even when operational details are missing', async () => {
    const input = { ...eventInput(), description: '', rules: '', eligibility: '', startsAt: null, endsAt: null, venue: '', judgingCriteria: [], prizes: [] }
    const created = await createEvent(request('admin-a', { editionId: EDITION_ID, event: input }))
    await expect(publishEvent(request('admin-a', { editionId: EDITION_ID, eventId: created.eventId }))).resolves.toMatchObject({ editionId: EDITION_ID, eventId: created.eventId })
    const snapshot = await database.doc(`editions/${EDITION_ID}/events/${created.eventId}`).get()
    expect(snapshot.data()).toMatchObject({ status: 'PUBLISHED', startsAt: null, endsAt: null, venue: '', judgingCriteria: [], prizes: [], feeAmountPaise: input.feeAmountPaise })
  })

  it('rejects publication of a stored draft with invalid registration constraints', async () => {
    const created = await createEvent(request('admin-a', { editionId: EDITION_ID, event: eventInput() }))
    const ref = database.doc(`editions/${EDITION_ID}/events/${created.eventId}`)
    await ref.update({ feeAmountPaise: -1 })
    await expect(publishEvent(request('admin-a', { editionId: EDITION_ID, eventId: created.eventId }))).rejects.toMatchObject({ code: 'failed-precondition' })
    expect((await ref.get()).data()).toMatchObject({ status: 'DRAFT', publishedAt: null })
  })

  it('publishes additional drafts while registration is open without unlocking configuration edits', async () => {
    const created = await createEvent(request('admin-a', { editionId: EDITION_ID, event: eventInput() }))
    await database.doc(`editions/${EDITION_ID}`).update({ status: 'REGISTRATION_OPEN' })
    const target = { editionId: EDITION_ID, eventId: created.eventId }
    const ref = database.doc(`editions/${EDITION_ID}/events/${created.eventId}`)
    await expect(updateEvent(request('admin-a', { ...target, event: eventInput() }))).rejects.toMatchObject({ code: 'failed-precondition' })
    await expect(createEvent(request('admin-a', { editionId: EDITION_ID, event: eventInput('new-event') }))).rejects.toMatchObject({ code: 'failed-precondition' })
    await expect(publishEvent(request(null, target))).rejects.toMatchObject({ code: 'unauthenticated' })
    await expect(publishEvent(request('user-a', target, false))).rejects.toMatchObject({ code: 'permission-denied' })
    const before = (await ref.get()).data()
    await expect(publishEvent(request('admin-a', target))).resolves.toEqual(target)
    const after = (await ref.get()).data()
    expect(after).toEqual({ ...before, status: 'PUBLISHED', publishedAt: expect.any(Timestamp), updatedAt: expect.any(Timestamp) })
    await expect(publishEvent(request('admin-a', target))).resolves.toEqual(target)
    expect((await ref.get()).data()).toEqual(after)
  })

  it('bulk-publishes registration-ready drafts while registration is open and leaves invalid drafts unchanged', async () => {
    const a = await createEvent(request('admin-a', { editionId: EDITION_ID, event: eventInput('valid-a') }))
    const b = await createEvent(request('admin-a', { editionId: EDITION_ID, event: eventInput('invalid-b') }))
    const c = await createEvent(request('admin-a', { editionId: EDITION_ID, event: eventInput('valid-c') }))
    await database.doc(`editions/${EDITION_ID}/events/${b.eventId}`).update({ feeAmountPaise: -1 })
    await database.doc(`editions/${EDITION_ID}`).update({ status: 'REGISTRATION_OPEN' })
    const bulk = createBulkEventPublishHandler(database)
    const target = { editionId: EDITION_ID, eventIds: [a.eventId, b.eventId, c.eventId] }
    await expect(bulk(request('user-a', target, false))).rejects.toMatchObject({ code: 'permission-denied' })
    const result = await bulk(request('admin-a', target))
    expect(result.results).toMatchObject([
      { eventId: a.eventId, status: 'PUBLISHED' },
      { eventId: b.eventId, status: 'FAILED' },
      { eventId: c.eventId, status: 'PUBLISHED' },
    ])
    expect((await database.doc(`editions/${EDITION_ID}/events/${b.eventId}`).get()).data()).toMatchObject({ status: 'DRAFT', publishedAt: null })
  })

  it.each(['DRAFT', 'REGISTRATION_CLOSED', 'LIVE', 'RESULT_FINALIZATION', 'COMPLETED', 'ARCHIVED'])('rejects new single and bulk publication during %s', async (status) => {
    const created = await createEvent(request('admin-a', { editionId: EDITION_ID, event: eventInput() }))
    await database.doc(`editions/${EDITION_ID}`).update({ status })
    await expect(publishEvent(request('admin-a', { editionId: EDITION_ID, eventId: created.eventId }))).rejects.toMatchObject({ code: 'failed-precondition' })
    const result = await createBulkEventPublishHandler(database)(request('admin-a', { editionId: EDITION_ID, eventIds: [created.eventId] }))
    expect(result.results).toMatchObject([{ eventId: created.eventId, status: 'FAILED' }])
    expect((await database.doc(`editions/${EDITION_ID}/events/${created.eventId}`).get()).data()).toMatchObject({ status: 'DRAFT', publishedAt: null })
  })

  it('allows published operational edits but preserves registration fields and locks edits at LIVE', async () => {
    const original = eventInput()
    const created = await createEvent(request('admin-a', { editionId: EDITION_ID, event: { ...original, judgingCriteria: [] } }))
    const target = { editionId: EDITION_ID, eventId: created.eventId }
    await publishEvent(request('admin-a', target))
    await database.doc(`editions/${EDITION_ID}`).update({ status: 'REGISTRATION_OPEN' })
    await updateEvent(request('admin-a', { ...target, event: { ...original, venue: 'Updated stage', feeAmountPaise: 100, maxEntriesPerCompany: 3 } }))
    const ref = database.doc(`editions/${EDITION_ID}/events/${created.eventId}`)
    expect((await ref.get()).data()).toMatchObject({ status: 'PUBLISHED', venue: 'Updated stage', judgingCriteria: original.judgingCriteria, feeAmountPaise: original.feeAmountPaise, maxEntriesPerCompany: original.maxEntriesPerCompany })
    await database.doc(`editions/${EDITION_ID}`).update({ status: 'LIVE' })
    await expect(updateEvent(request('admin-a', { ...target, event: { ...original, venue: 'Blocked stage' } }))).rejects.toMatchObject({ code: 'failed-precondition' })
    expect((await ref.get()).data()?.venue).toBe('Updated stage')
  })

  it('fails closed for a legacy event without its code reservation', async () => {
    const created = await createEvent(request('admin-a', { editionId: EDITION_ID, event: eventInput() }))
    await database.doc(`editions/${EDITION_ID}/eventCodeReservations/classical-group-dance`).delete()
    await expect(createEvent(request('admin-a', { editionId: EDITION_ID, event: eventInput() }))).rejects.toMatchObject({ code: 'already-exists' })
    await expect(updateEvent(request('admin-a', { editionId: EDITION_ID, eventId: created.eventId, event: { ...eventInput(), name: 'Unsafe update' } }))).rejects.toMatchObject({ code: 'failed-precondition' })
    await expect(publishEvent(request('admin-a', { editionId: EDITION_ID, eventId: created.eventId }))).rejects.toMatchObject({ code: 'failed-precondition' })
    expect((await database.collection(`editions/${EDITION_ID}/events`).get()).size).toBe(1)
    expect(created.eventId).toBeTruthy()
  })
})
