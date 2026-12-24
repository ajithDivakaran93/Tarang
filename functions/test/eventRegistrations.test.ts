import { CofeeSandboxHttpError } from '../src/cofeeSandbox'
import { cofeeParticipantCheckoutHandler } from "../src/cofeeParticipantCheckout"
import { reserveSandboxParticipantOrder, submitSandboxParticipantOrder, reconcileSandboxParticipantOrder } from "../src/cofeePaymentFoundation"
import { readVisibleRegistrationDocuments } from '../src/registrationVisibility'
import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { createHash } from 'node:crypto'
import { getFirestore, Timestamp, type Firestore } from 'firebase-admin/firestore'
import type { CallableRequest } from 'firebase-functions/v2/https'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  cancelEventRegistrationHandler,
  createGroupEventRegistrationHandler,
  createCoordinatorGroupRegistrationHandler,
  createIndividualEventRegistrationHandler,
  listMyEventRegistrationsHandler,
  respondToGroupEventRegistrationHandler,
} from '../src/eventRegistrations'
import { createExpireEventRegistrationsHandler } from '../src/expireEventRegistrations'

const PROJECT_ID = 'demo-tarang-phase1c2a'; const EDITION = 'edition-registration'; const EVENT = 'event-a'; const COMPANY = 'company-a'
let app: App; let database: Firestore
let createIndividual: ReturnType<typeof createIndividualEventRegistrationHandler>; let createGroup: ReturnType<typeof createGroupEventRegistrationHandler>; let respond: ReturnType<typeof respondToGroupEventRegistrationHandler>; let cancel: ReturnType<typeof cancelEventRegistrationHandler>; let listMine: ReturnType<typeof listMyEventRegistrationsHandler>; let expire: ReturnType<typeof createExpireEventRegistrationsHandler>
function request(uid: string | null, data: unknown) { return { auth: uid ? { uid, token: {} } : undefined, data } as unknown as CallableRequest<unknown> }
function user(uid: string, overrides: Record<string, unknown> = {}) { const now = Timestamp.now(); return { uid, mobileE164: '+919876543210', mobileVerified: true, fullName: `Participant ${uid}`, email: 'participant@example.com', gender: 'MALE', status: 'ACTIVE', profileCompleted: true, createdAt: now, updatedAt: now, ...overrides } }
function edition(overrides: Record<string, unknown> = {}) { const now = Timestamp.now(); return { id: EDITION, name: 'Tarang', code: 'tarang', seasonLabel: null, status: 'REGISTRATION_OPEN', startDate: null, endDate: null, registrationOpenAt: null, registrationCloseAt: null, isPublic: true, isFeatured: false, branding: { title: null, subtitle: null, logoUrl: null }, featureFlags: { companyPortal: false, submissions: false, whatsapp: false, certificates: false, publicLeaderboard: false, qr: false }, createdAt: now, updatedAt: now, ...overrides } }
function event(type: 'INDIVIDUAL' | 'GROUP' = 'INDIVIDUAL', overrides: Record<string, unknown> = {}) { const now = Timestamp.now(); return { id: EVENT, editionId: EDITION, name: type === 'GROUP' ? 'Group Dance' : 'Solo Song', code: type === 'GROUP' ? 'group-dance' : 'solo-song', category: 'Arts', type, mode: 'LIVE', description: 'Published event.', rules: 'Follow the rules.', eligibility: 'Edition participants.', minParticipants: type === 'GROUP' ? 2 : 1, maxParticipants: type === 'GROUP' ? 5 : 1, maxEntriesPerParticipant: 1, maxEntriesPerCompany: 5, capacity: 5, feeAmountPaise: 0, currency: 'INR', registrationOpenAt: Timestamp.fromMillis(now.toMillis() - 60_000), registrationCloseAt: Timestamp.fromMillis(now.toMillis() + 3_600_000), startsAt: Timestamp.fromMillis(now.toMillis() + 7_200_000), endsAt: Timestamp.fromMillis(now.toMillis() + 10_800_000), venue: 'Main Stage', judgingCriteria: ['Skill'], prizes: [{ position: 1, label: 'First', points: 10 }], status: 'PUBLISHED', publishedAt: now, createdAt: now, updatedAt: now, ...overrides } }
function membership(uid: string, tarangId: string, overrides: Record<string, unknown> = {}) { const now = Timestamp.now(); return { editionId: EDITION, userId: uid, tarangId, companyId: COMPANY, companyNameSnapshot: 'Example Company', createdAt: now, updatedAt: now, ...overrides } }
async function seedParticipant(uid: string, tarangId: string, overrides: Record<string, unknown> = {}) { await database.doc(`users/${uid}`).set(user(uid)); await database.doc(`editions/${EDITION}/memberships/${uid}`).set(membership(uid, tarangId, overrides)) }
async function seed(type: 'INDIVIDUAL' | 'GROUP' = 'INDIVIDUAL', eventOverrides: Record<string, unknown> = {}) { await database.doc(`editions/${EDITION}`).set(edition()); await database.doc(`editions/${EDITION}/events/${EVENT}`).set(event(type, eventOverrides)); await seedParticipant('user-a', 'TRG26-00001') }

beforeAll(() => { process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080'; app = initializeApp({ projectId: PROJECT_ID }, `event-registration-${Date.now()}`); database = getFirestore(app); createIndividual = createIndividualEventRegistrationHandler(database); createGroup = createGroupEventRegistrationHandler(database); respond = respondToGroupEventRegistrationHandler(database); cancel = cancelEventRegistrationHandler(database); listMine = listMyEventRegistrationsHandler(database); expire = createExpireEventRegistrationsHandler(database) })
beforeEach(async () => { const response = await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`, { method: 'DELETE' }); if (!response.ok) throw new Error('Unable to clear Firestore Emulator.') })
afterAll(async () => deleteApp(app))

describe('participant event registration transactions', () => {
  it('requires authentication and strict input', async () => {
    await expect(createIndividual(request(null, { editionId: EDITION, eventId: EVENT, idempotencyKey: 'request-1234567890' }))).rejects.toMatchObject({ code: 'unauthenticated' })
    await expect(createIndividual(request('user-a', { editionId: EDITION, eventId: EVENT, idempotencyKey: 'request-1234567890', fee: 0 }))).rejects.toMatchObject({ code: 'invalid-argument' })
  })

  it.each(['INDIVIDUAL', 'GROUP'] as const)('requires an active test grant for %s registration even with existing membership', async type => {
    await seed(type)
    await database.doc(`editions/${EDITION}`).update({ isTest: true, isPublic: false })
    const grant = database.doc(`editions/${EDITION}/testAccess/user-a`)
    const payload = { editionId: EDITION, eventId: EVENT, idempotencyKey: 'request-test-grant-0001' }
    const register = () => type === 'INDIVIDUAL'
      ? createIndividual(request('user-a', payload))
      : createCoordinatorGroupRegistrationHandler(database)(request('user-a', { ...payload, members: [] }))
    await expect(register()).rejects.toMatchObject({ code: 'permission-denied' })
    await grant.set({ editionId: EDITION, uid: 'user-a', active: true })
    expect((await register()).registration).toMatchObject({ status: 'CONFIRMED', type })
    await grant.update({ active: false })
    await expect(register()).rejects.toMatchObject({ code: 'permission-denied' })
    expect((await database.collection(`editions/${EDITION}/eventRegistrations`).get()).size).toBe(1)
  })

  it('confirms a free individual entry with server-derived snapshots and counters', async () => {
    await seed(); const result = await createIndividual(request('user-a', { editionId: EDITION, eventId: EVENT, idempotencyKey: 'request-individual-0001' }))
    expect(result.registration).toMatchObject({ status: 'CONFIRMED', paymentStatus: 'NOT_REQUIRED', amountPaise: 0, participantIds: ['user-a'], eventNameSnapshot: 'Solo Song', companyNameSnapshot: 'Example Company', paymentResponsibility: { type: 'PARTICIPANT', userId: 'user-a', companyId: null, batchId: null }, paymentOrderId: null })
    expect((await database.doc(`editions/${EDITION}/eventRegistrationCounters/${EVENT}`).get()).data()).toMatchObject({ heldEntries: 1, confirmedEntries: 1 })
  })

  it('keeps paid registrations pending with a server expiry and never marks them paid', async () => {
    await seed('INDIVIDUAL', { feeAmountPaise: 25000 }); const result = await createIndividual(request('user-a', { editionId: EDITION, eventId: EVENT, idempotencyKey: 'request-paid-entry-01' }))
    expect(result.registration).toMatchObject({ status: 'PENDING_PAYMENT', paymentStatus: 'PENDING', amountPaise: 25000 })
    expect(result.registration.expiresAt).toBeTruthy()
    expect(new Date(result.registration.expiresAt!).getTime() - new Date(result.registration.createdAt).getTime()).toBe(48 * 60 * 60_000)
  })

  it('returns an idempotent retry without consuming capacity twice', async () => {
    await seed(); const payload = { editionId: EDITION, eventId: EVENT, idempotencyKey: 'request-idempotent-01' }
    const [first, second] = await Promise.all([createIndividual(request('user-a', payload)), createIndividual(request('user-a', payload))])
    expect(first.registration.id).toBe(second.registration.id)
    expect((await database.doc(`editions/${EDITION}/eventRegistrationCounters/${EVENT}`).get()).data()?.heldEntries).toBe(1)
  })

  it('enforces participant limits and concurrent event capacity', async () => {
    await seed('INDIVIDUAL', { capacity: 1 }); await seedParticipant('user-b', 'TRG26-00002')
    const results = await Promise.allSettled([
      createIndividual(request('user-a', { editionId: EDITION, eventId: EVENT, idempotencyKey: 'request-capacity-a01' })),
      createIndividual(request('user-b', { editionId: EDITION, eventId: EVENT, idempotencyKey: 'request-capacity-b01' })),
    ])
    expect(results.filter((item) => item.status === 'fulfilled')).toHaveLength(1); expect(results.filter((item) => item.status === 'rejected')).toHaveLength(1)
  })

  it.each([
    [{ status: 'REGISTRATION_CLOSED' }, {}, 'failed-precondition'],
    [{ isPublic: false }, {}, 'failed-precondition'],
    [{}, { status: 'DRAFT' }, 'failed-precondition'],
    [{}, { registrationOpenAt: Timestamp.fromMillis(Date.now() + 60_000) }, 'failed-precondition'],
    [{}, { registrationCloseAt: Timestamp.fromMillis(Date.now() - 1_000) }, 'failed-precondition'],
  ])('rejects ineligible edition or event state', async (editionOverrides, eventOverrides, code) => {
    await seed()
    if (Object.keys(editionOverrides).length > 0) await database.doc(`editions/${EDITION}`).update(editionOverrides)
    if (Object.keys(eventOverrides).length > 0) await database.doc(`editions/${EDITION}/events/${EVENT}`).update(eventOverrides)
    await expect(createIndividual(request('user-a', { editionId: EDITION, eventId: EVENT, idempotencyKey: 'request-ineligible-01' }))).rejects.toMatchObject({ code })
  })

  it('rejects missing membership and inactive users', async () => {
    await seed(); await database.doc(`editions/${EDITION}/memberships/user-a`).delete()
    await expect(createIndividual(request('user-a', { editionId: EDITION, eventId: EVENT, idempotencyKey: 'request-missing-member' }))).rejects.toMatchObject({ code: 'failed-precondition' })
    await seedParticipant('user-a', 'TRG26-00001'); await database.doc('users/user-a').update({ status: 'SUSPENDED' })
    await expect(createIndividual(request('user-a', { editionId: EDITION, eventId: EVENT, idempotencyKey: 'request-inactive-user' }))).rejects.toMatchObject({ code: 'permission-denied' })
  })

  it('enforces participant and company entry limits from transactional counters', async () => {
    await seed('INDIVIDUAL', { maxEntriesPerParticipant: 1, maxEntriesPerCompany: 1 }); await seedParticipant('user-b', 'TRG26-00002')
    await createIndividual(request('user-a', { editionId: EDITION, eventId: EVENT, idempotencyKey: 'request-limit-first-01' }))
    await expect(createIndividual(request('user-a', { editionId: EDITION, eventId: EVENT, idempotencyKey: 'request-limit-second01' }))).rejects.toMatchObject({ code: 'resource-exhausted' })
    await expect(createIndividual(request('user-b', { editionId: EDITION, eventId: EVENT, idempotencyKey: 'request-company-limit1' }))).rejects.toMatchObject({ code: 'resource-exhausted' })
  })

  it('creates a group invitation without claiming event capacity', async () => {
    await seed('GROUP'); await seedParticipant('user-b', 'TRG26-00002')
    const result = await createGroup(request('user-a', { editionId: EDITION, eventId: EVENT, memberTarangIds: ['TRG26-00002'], idempotencyKey: 'request-group-entry-01' }))
    expect(result.registration).toMatchObject({ status: 'PENDING_MEMBER_CONFIRMATION', confirmedParticipantIds: ['user-a'], pendingParticipantIds: ['user-b'] })
    expect((await database.doc(`editions/${EDITION}/eventRegistrationCounters/${EVENT}`).get()).exists).toBe(false)
  })

  it('requires same-company valid members and does not disclose profiles', async () => {
    await seed('GROUP'); await seedParticipant('user-b', 'TRG26-00002', { companyId: 'other-company' })
    await expect(createGroup(request('user-a', { editionId: EDITION, eventId: EVENT, memberTarangIds: ['TRG26-00002'], idempotencyKey: 'request-cross-company' }))).rejects.toMatchObject({ code: 'failed-precondition' })
    await expect(createGroup(request('user-a', { editionId: EDITION, eventId: EVENT, memberTarangIds: ['TRG26-99999'], idempotencyKey: 'request-missing-person' }))).rejects.toMatchObject({ code: 'failed-precondition' })
  })

  it('confirms a free group only after the invited member accepts', async () => {
    await seed('GROUP'); await seedParticipant('user-b', 'TRG26-00002')
    const created = await createGroup(request('user-a', { editionId: EDITION, eventId: EVENT, memberTarangIds: ['TRG26-00002'], idempotencyKey: 'request-group-accept1' }))
    const accepted = await respond(request('user-b', { editionId: EDITION, registrationId: created.registration.id, decision: 'ACCEPT' }))
    expect(accepted.registration).toMatchObject({ status: 'CONFIRMED', confirmedParticipantIds: ['user-a', 'user-b'], pendingParticipantIds: [] })
    expect((await database.doc(`editions/${EDITION}/eventRegistrationCounters/${EVENT}`).get()).data()).toMatchObject({ heldEntries: 1, confirmedEntries: 1 })
  })

  it('serializes concurrent group acceptances and claims capacity once', async () => {
    await seed('GROUP'); await seedParticipant('user-b', 'TRG26-00002'); await seedParticipant('user-c', 'TRG26-00003')
    const created = await createGroup(request('user-a', { editionId: EDITION, eventId: EVENT, memberTarangIds: ['TRG26-00002', 'TRG26-00003'], idempotencyKey: 'request-group-race001' }))
    const results = await Promise.all([
      respond(request('user-b', { editionId: EDITION, registrationId: created.registration.id, decision: 'ACCEPT' })),
      respond(request('user-c', { editionId: EDITION, registrationId: created.registration.id, decision: 'ACCEPT' })),
    ])
    expect(results.some((item) => item.registration.status === 'CONFIRMED')).toBe(true)
    const stored = await database.doc(`editions/${EDITION}/eventRegistrations/${created.registration.id}`).get()
    expect(stored.data()).toMatchObject({ status: 'CONFIRMED', pendingParticipantIds: [] })
    expect(new Set(stored.data()?.confirmedParticipantIds)).toEqual(new Set(['user-a', 'user-b', 'user-c']))
    expect((await database.doc(`editions/${EDITION}/eventRegistrationCounters/${EVENT}`).get()).data()).toMatchObject({ heldEntries: 1, confirmedEntries: 1 })
  })

  it('decline preserves history and releases participant holds', async () => {
    await seed('GROUP'); await seedParticipant('user-b', 'TRG26-00002')
    const created = await createGroup(request('user-a', { editionId: EDITION, eventId: EVENT, memberTarangIds: ['TRG26-00002'], idempotencyKey: 'request-group-decline' }))
    const declined = await respond(request('user-b', { editionId: EDITION, registrationId: created.registration.id, decision: 'DECLINE' }))
    expect(declined.registration.status).toBe('DECLINED')
    expect((await database.doc(`editions/${EDITION}/eventParticipantRegistrationCounters/${createHashKey(EVENT, 'user-a')}`).get()).data()?.heldEntries).toBe(0)
  })

  it('prevents another user from responding and supports initiator cancellation', async () => {
    await seed('GROUP'); await seedParticipant('user-b', 'TRG26-00002'); await seedParticipant('user-c', 'TRG26-00003')
    const created = await createGroup(request('user-a', { editionId: EDITION, eventId: EVENT, memberTarangIds: ['TRG26-00002'], idempotencyKey: 'request-group-secure1' }))
    await expect(respond(request('user-c', { editionId: EDITION, registrationId: created.registration.id, decision: 'ACCEPT' }))).rejects.toMatchObject({ code: 'permission-denied' })
    const cancelled = await cancel(request('user-a', { editionId: EDITION, registrationId: created.registration.id })); expect(cancelled.registration.status).toBe('CANCELLED')
    await expect(cancel(request('user-b', { editionId: EDITION, registrationId: created.registration.id }))).rejects.toMatchObject({ code: 'permission-denied' })
  })

  it('releases a cancelled paid hold so a later entry may claim capacity', async () => {
    await seed('INDIVIDUAL', { feeAmountPaise: 10000, capacity: 1 }); await seedParticipant('user-b', 'TRG26-00002')
    const created = await createIndividual(request('user-a', { editionId: EDITION, eventId: EVENT, idempotencyKey: 'request-paid-cancel01' }))
    await cancel(request('user-a', { editionId: EDITION, registrationId: created.registration.id }))
    const replacement = await createIndividual(request('user-b', { editionId: EDITION, eventId: EVENT, idempotencyKey: 'request-paid-replace1' }))
    expect(replacement.registration.status).toBe('PENDING_PAYMENT')
    expect((await database.doc(`editions/${EDITION}/eventRegistrationCounters/${EVENT}`).get()).data()?.heldEntries).toBe(1)
  })

  it('lists only registrations containing the authenticated participant', async () => {
    await seed(); await createIndividual(request('user-a', { editionId: EDITION, eventId: EVENT, idempotencyKey: 'request-list-entry-01' }))
    const result = await listMine(request('user-a', { editionId: EDITION })); expect(result.registrations).toHaveLength(1)
  })

  it('scans past expired pages when applying the visible record limit', async () => {
    const collection = database.collection('visibility-fixtures')
    await collection.doc('a').set({status:'EXPIRED'})
    await collection.doc('b').set({status:'CONFIRMED'})
    expect((await readVisibleRegistrationDocuments(collection, 1)).map(doc=>doc.id)).toEqual(['b'])
    expect((await collection.doc('a').get()).data()?.status).toBe('EXPIRED')
  })

  it('expires an abandoned paid reservation and releases capacity safely', async () => {
    await seed('INDIVIDUAL', { feeAmountPaise: 10000 }); const created = await createIndividual(request('user-a', { editionId: EDITION, eventId: EVENT, idempotencyKey: 'request-expiry-entry1' }))
    await database.doc(`editions/${EDITION}/eventRegistrations/${created.registration.id}`).update({ expiresAt: Timestamp.fromMillis(Date.now() - 1_000) })
    const result = await expire(); expect(result.expired).toBe(1)
    expect((await database.doc(`editions/${EDITION}/eventRegistrations/${created.registration.id}`).get()).data()?.status).toBe('EXPIRED')
    expect((await listMine(request('user-a', { editionId: EDITION }))).registrations).toEqual([])
    expect((await database.doc(`editions/${EDITION}/eventRegistrationCounters/${EVENT}`).get()).data()?.heldEntries).toBe(0)

    const retry = await expire()
    expect(retry.expired).toBe(0)
    expect((await database.doc(`editions/${EDITION}/eventRegistrationCounters/${EVENT}`).get()).data()).toMatchObject({ heldEntries: 0, confirmedEntries: 0 })
    expect((await database.doc(`editions/${EDITION}/eventParticipantRegistrationCounters/${createHashKey(EVENT, 'user-a')}`).get()).data()).toMatchObject({ heldEntries: 0, confirmedEntries: 0 })
  })
})

function createHashKey(...parts: string[]) {
  return createHash('sha256').update(parts.join('\u0000')).digest('hex')
}

describe('internal Cofee consolidated payment foundation', () => {
  const input = (ids: string[]) => ({ editionId: EDITION, registrationIds: ids })
  const customer = { customer_reference_id: 'user-a', name: 'Tester', email: 'participant@example.com', mobile: '+919876543210' }
  async function prepare() {
    await seed('INDIVIDUAL', { feeAmountPaise: 100, maxEntriesPerParticipant: 3 })
    await database.doc(`editions/${EDITION}`).update({ isTest: true, isPublic: false })
    await database.doc(`editions/${EDITION}/testAccess/user-a`).set({ editionId: EDITION, uid: 'user-a', active: true })
    const a = await createIndividual(request('user-a', { editionId: EDITION, eventId: EVENT, idempotencyKey: 'payment-solo-000001' }))
    const b = await createIndividual(request('user-a', { editionId: EDITION, eventId: EVENT, idempotencyKey: 'payment-solo-000002' }))
    return [a.registration.id, b.registration.id]
  }
  it('reserves once, rejects overlap and withdrawal, confirms all entries and counters exactly once', async () => {
    const ids = await prepare()
    const order = await reserveSandboxParticipantOrder(database, 'user-a', input(ids), 'branch')
    expect(order.amountPaise).toBe(200)
    expect((await reserveSandboxParticipantOrder(database, 'user-a', input([...ids].reverse()), 'branch')).id).toBe(order.id)
    await expect(reserveSandboxParticipantOrder(database, 'user-a', input([ids[0]]), 'branch')).rejects.toThrow()
    await expect(cancel(request('user-a', { editionId: EDITION, registrationId: ids[0] }))).rejects.toThrow()
    const verified = { providerOrderId: 'provider-id', paidAt: new Date() }
    const client = { create: async () => verified, lookup: async () => verified }
    expect(await submitSandboxParticipantOrder(database, EDITION, order.id, client, customer)).toBe('PAID')
    expect(await reconcileSandboxParticipantOrder(database, EDITION, order.id, client)).toBe('PAID')
    for (const id of ids) expect((await database.doc(`editions/${EDITION}/eventRegistrations/${id}`).get()).data()).toMatchObject({ status: 'CONFIRMED', paymentStatus: 'PAID', expiresAt: null, paymentOrderId: order.id })
    expect((await database.doc(`editions/${EDITION}/eventRegistrationCounters/${EVENT}`).get()).data()).toMatchObject({ heldEntries: 2, confirmedEntries: 2 })
  })
  it('recovers an ambiguous creation without issuing a second POST, and never restores expired capacity', async () => {
    const ids = await prepare()
    const order = await reserveSandboxParticipantOrder(database, 'user-a', input(ids), 'branch')
    let calls = 0
    const client = { create: async () => { calls++; throw new Error('timeout') }, lookup: async () => ({ providerOrderId: 'provider-id', paidAt: new Date() }) }
    await expect(submitSandboxParticipantOrder(database, EDITION, order.id, client, customer)).rejects.toThrow()
    await expect(submitSandboxParticipantOrder(database, EDITION, order.id, client, customer)).rejects.toThrow()
    expect(calls).toBe(1)
    for (const id of ids) await database.doc(`editions/${EDITION}/eventRegistrations/${id}`).update({ expiresAt: Timestamp.fromMillis(Date.now() - 1000) })
    await expire()
    expect(await reconcileSandboxParticipantOrder(database, EDITION, order.id, client)).toBe('REFUND_PENDING')
    expect((await database.doc(`editions/${EDITION}/eventRegistrationCounters/${EVENT}`).get()).data()).toMatchObject({ heldEntries: 0, confirmedEntries: 0 })
  })
  it('rejects public editions and revoked tester access', async () => {
    const ids = await prepare()
    await database.doc(`editions/${EDITION}/testAccess/user-a`).update({ active: false })
    await expect(reserveSandboxParticipantOrder(database, 'user-a', input(ids), 'branch')).rejects.toMatchObject({ code: 'permission-denied' })
    await database.doc(`editions/${EDITION}`).update({ isTest: false, isPublic: true })
    await expect(reserveSandboxParticipantOrder(database, 'user-a', input(ids), 'branch')).rejects.toThrow()
  })
})

describe('Cofee participant callable, private sandbox only', () => {
  const config = { enabled: true, editionId: EDITION, branchId: 'test-branch', publishableKey: 'publishable-test', apiKey: 'server-secret-test' }
  async function prepare() {
    await seed('GROUP', { feeAmountPaise: 200 })
    await database.doc(`editions/${EDITION}`).update({ isTest: true, isPublic: false })
    await database.doc(`editions/${EDITION}/testAccess/user-a`).set({ editionId: EDITION, uid: 'user-a', active: true })
    const group = await createCoordinatorGroupRegistrationHandler(database)(request('user-a', { editionId: EDITION, eventId: EVENT, members: [], idempotencyKey: 'test-checkout-group-001' }))
    return group.registration.id
  }
  it('creates one order for coordinator-only group, resumes same order, and settles only via verified status', async () => {
    const id = await prepare()
    let calls = 0; let paid = false
    const factory = () => ({
      create: async (_order: unknown, customer: { email: string }) => { calls++; expect(customer.email).toBe('participant@example.com'); return { providerOrderId: 'cofee-order', paidAt: null } },
      lookup: async () => ({ providerOrderId: 'cofee-order', paidAt: paid ? new Date() : null }),
    })
    const handler = cofeeParticipantCheckoutHandler(database, () => config, factory)
    const list = await handler(request('user-a', { action: 'list', editionId: EDITION }))
    expect(list).toEqual({ enabled: true, orders: [] })
    const result = await handler(request('user-a', { action: 'create', editionId: EDITION, registrationIds: [id] }))
    expect(result).toMatchObject({ enabled: true, order: { amountPaise: 200, status: 'PENDING' }, checkout: { publishableKey: 'publishable-test', providerOrderId: 'cofee-order', environment: 'sandbox' } })
    expect(JSON.stringify(result)).not.toContain(config.apiKey)
    if (!('order' in result) || !result.order) throw new Error('Expected order.')
    const orderId = result.order.id
    await handler(request('user-a', { action: 'resume', editionId: EDITION, orderId }))
    expect(calls).toBe(1)
    await expect(handler(request('user-a', { action: 'check', editionId: EDITION, orderId, status: 'PAID' }))).rejects.toMatchObject({ code: 'invalid-argument' })
    expect(await handler(request('user-a', { action: 'check', editionId: EDITION, orderId }))).toMatchObject({ order: { status: 'PENDING' }, checkout: null })
    paid = true
    expect(await handler(request('user-a', { action: 'check', editionId: EDITION, orderId }))).toMatchObject({ order: { status: 'PAID' }, checkout: null })
    expect((await database.doc(`editions/${EDITION}/eventRegistrations/${id}`).get()).data()).toMatchObject({ status: 'CONFIRMED', paymentStatus: 'PAID' })
  })
  it.each([404, 401, 500, 200])('requires organizer confirmation and exact reference 404 before a one-time recovery (%s)', async status => {
    const id = await prepare()
    const references: string[] = []
    let recovered = false
    const handler = cofeeParticipantCheckoutHandler(database, () => config, () => ({
      create: async order => {
        references.push(order.id)
        if (references.length === 1) throw new Error('Original create unavailable')
        recovered = true
        return { providerOrderId: 'recovered-order', paidAt: null }
      },
      lookup: async (_order, providerId) => {
        if (recovered || status === 200) return { providerOrderId: 'recovered-order', paidAt: null }
        throw new CofeeSandboxHttpError(providerId ? 'lookup-by-id' : 'lookup-by-reference', status)
      },
    }))
    const result = await handler(request('user-a', { action: 'create', editionId: EDITION, registrationIds: [id] }))
    if (!('order' in result) || !result.order) throw new Error('Expected order.')
    const orderId = result.order.id
    const admin = (data: unknown) => ({ ...request('user-a', data), auth: { uid: 'user-a', token: { admin: true } } } as unknown as CallableRequest<unknown>)
    const recovery = { action: 'recover', editionId: EDITION, orderId, confirmedAbsent: true }
    await expect(handler(request('user-a', recovery))).rejects.toMatchObject({ code: 'permission-denied' })
    await expect(handler(admin({ ...recovery, confirmedAbsent: false }))).rejects.toMatchObject({ code: 'invalid-argument' })
    if (status !== 200) {
      await handler(request('user-a', { action: 'resume', editionId: EDITION, orderId }))
      expect(references).toEqual([orderId])
    }
    if (status === 401 || status === 500) {
      await expect(handler(admin(recovery))).rejects.toMatchObject({ code: 'failed-precondition' })
      expect(references).toEqual([orderId])
    } else {
      expect(await handler(admin(recovery))).toMatchObject({ order: { id: orderId, status: 'PENDING', recoveryAvailable: false }, checkout: { providerOrderId: 'recovered-order' } })
      await expect(handler(admin(recovery))).rejects.toMatchObject({ code: 'failed-precondition' })
      expect(references).toEqual(status === 404 ? [orderId, orderId] : [orderId])
      expect((await database.doc(`editions/${EDITION}/eventRegistrations/${id}`).get()).data()).toMatchObject({ paymentOrderId: orderId, status: 'PENDING_PAYMENT' })
    }
  })
  it('enforces disabled switch, tester grant, authenticated UID and order owner', async () => {
    const id = await prepare()
    const client = { create: async () => ({ providerOrderId: 'cofee-order', paidAt: null }), lookup: async () => ({ providerOrderId: 'cofee-order', paidAt: null }) }
    const off = cofeeParticipantCheckoutHandler(database, () => ({ ...config, enabled: false }), () => client)
    expect(await off(request('user-a', { action: 'list', editionId: EDITION }))).toEqual({ enabled: false, orders: [] })
    await expect(off(request('user-a', { action: 'create', editionId: EDITION, registrationIds: [id] }))).rejects.toMatchObject({ code: 'failed-precondition' })
    const handler = cofeeParticipantCheckoutHandler(database, () => config, () => client)
    await expect(handler(request(null, { action: 'list', editionId: EDITION }))).rejects.toMatchObject({ code: 'unauthenticated' })
    const result = await handler(request('user-a', { action: 'create', editionId: EDITION, registrationIds: [id] }))
    if (!('order' in result) || !result.order) throw new Error('Expected order.')
    await seedParticipant('user-b', 'TRG26-00002')
    await database.doc(`editions/${EDITION}/testAccess/user-b`).set({ editionId: EDITION, uid: 'user-b', active: true })
    await expect(handler(request('user-b', { action: 'resume', editionId: EDITION, orderId: result.order.id }))).rejects.toMatchObject({ code: 'permission-denied' })
    await database.doc(`editions/${EDITION}/testAccess/user-a`).update({ active: false })
    await expect(handler(request('user-a', { action: 'check', editionId: EDITION, orderId: result.order.id }))).rejects.toMatchObject({ code: 'permission-denied' })
  })
})
