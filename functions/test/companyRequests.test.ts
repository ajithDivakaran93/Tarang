import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getFirestore, Timestamp, type Firestore } from 'firebase-admin/firestore'
import type { CallableRequest } from 'firebase-functions/v2/https'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  createSubmitCompanyRequestHandler,
  createWithdrawCompanyRequestHandler,
} from '../src/companyRequests'
import { createJoinEditionHandler } from '../src/joinEdition'

const PROJECT_ID = 'demo-tarang-phase1c2a'
const EDITION_ID = 'edition-a'
const SECOND_EDITION_ID = 'edition-b'
const COMPANY_ID = 'company-a'
const UID = 'participant-a'
const REQUESTED_NAME = 'New Arts Collective'

let app: App
let database: Firestore
let submitCompanyRequest: ReturnType<typeof createSubmitCompanyRequestHandler>
let withdrawCompanyRequest: ReturnType<typeof createWithdrawCompanyRequestHandler>
let joinEdition: ReturnType<typeof createJoinEditionHandler>

function callableRequest(uid: string | null, data: unknown) {
  return {
    auth: uid ? { uid, token: {} } : undefined,
    data,
  } as unknown as CallableRequest<unknown>
}

function expectCode(promise: Promise<unknown>, code: string) {
  return expect(promise).rejects.toMatchObject({ code })
}

function userDocument(uid = UID, overrides: Record<string, unknown> = {}) {
  const timestamp = Timestamp.fromMillis(1_700_000_000_000)
  return {
    uid,
    mobileE164: '+919876543210',
    mobileVerified: true,
    fullName: 'Active Participant',
    email: 'participant@example.com', gender: 'MALE',
    status: 'ACTIVE',
    profileCompleted: true,
    createdAt: timestamp,
    updatedAt: timestamp,
    ...overrides,
  }
}

function editionDocument(editionId = EDITION_ID, overrides: Record<string, unknown> = {}) {
  const timestamp = Timestamp.fromMillis(1_700_000_000_000)
  return {
    id: editionId,
    name: 'Tarang Edition',
    code: editionId,
    seasonLabel: null,
    status: 'REGISTRATION_OPEN',
    startDate: null,
    endDate: null,
    registrationOpenAt: null,
    registrationCloseAt: null,
    isPublic: true,
    isFeatured: false,
    branding: { title: null, subtitle: null, logoUrl: null },
    featureFlags: {
      companyPortal: false,
      submissions: false,
      whatsapp: false,
      certificates: false,
      publicLeaderboard: false,
      qr: false,
    },
    createdAt: timestamp,
    updatedAt: timestamp,
    ...overrides,
  }
}

function companyDocument(companyId = COMPANY_ID, overrides: Record<string, unknown> = {}) {
  const timestamp = Timestamp.fromMillis(1_700_000_000_000)
  return {
    id: companyId,
    name: 'UST Global',
    normalizedName: 'ust global',
    shortName: 'UST',
    status: 'ACTIVE',
    website: 'https://www.ust.com',
    createdAt: timestamp,
    updatedAt: timestamp,
    ...overrides,
  }
}

function policyDocument(editionId = EDITION_ID) {
  const timestamp = Timestamp.fromMillis(1_700_000_000_000)
  return {
    editionId,
    prefix: editionId === EDITION_ID ? 'TRG26' : 'TRG27',
    sequencePadding: 5,
    startingSequence: 1,
    createdAt: timestamp,
    updatedAt: timestamp,
  }
}

function membershipDocument(uid = UID, editionId = EDITION_ID) {
  const timestamp = Timestamp.fromMillis(1_700_000_000_000)
  return {
    editionId,
    userId: uid,
    tarangId: 'TRG26-00001',
    companyId: COMPANY_ID,
    companyNameSnapshot: 'UST Global',
    createdAt: timestamp,
    updatedAt: timestamp,
  }
}

function companyRequestDocument(
  requestId: string,
  requestedName = REQUESTED_NAME,
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN' = 'PENDING',
  uid = UID,
  editionId = EDITION_ID,
  overrides: Record<string, unknown> = {},
) {
  const timestamp = Timestamp.fromMillis(1_700_000_000_000)
  const terminal = status !== 'PENDING'
  return {
    requestId,
    path: `editions/${editionId}/companyRequests/${requestId}`,
    data: {
      editionId,
      userId: uid,
      requestedName,
      normalizedRequestedName: requestedName.trim().toLowerCase().replace(/\s+/g, ' '),
      status,
      resolutionDecision: status === 'APPROVED'
        ? 'APPROVE_EXISTING'
        : status === 'REJECTED'
          ? 'REJECT'
          : status === 'WITHDRAWN'
            ? 'WITHDRAW'
            : null,
      resolvedCompanyId: status === 'APPROVED' ? COMPANY_ID : null,
      createdAt: timestamp,
      updatedAt: timestamp,
      resolvedAt: terminal ? timestamp : null,
      resolvedByUid: terminal ? uid : null,
      ...overrides,
    },
  }
}

function reservationDocument(
  requestId: string,
  requestedName = REQUESTED_NAME,
  uid = UID,
  editionId = EDITION_ID,
  overrides: Record<string, unknown> = {},
) {
  return {
    editionId,
    userId: uid,
    requestId,
    normalizedRequestedName: requestedName.trim().toLowerCase().replace(/\s+/g, ' '),
    status: 'PENDING',
    createdAt: Timestamp.fromMillis(1_700_000_000_000),
    ...overrides,
  }
}

async function seedFoundation(options: {
  uid?: string
  user?: Record<string, unknown> | null
  edition?: Record<string, unknown> | null
  company?: Record<string, unknown> | null
  policy?: Record<string, unknown> | null
  editionId?: string
} = {}) {
  const uid = options.uid ?? UID
  const editionId = options.editionId ?? EDITION_ID
  const writes: Promise<unknown>[] = []
  if (options.user !== null) {
    writes.push(database.doc(`users/${uid}`).set(options.user ?? userDocument(uid)))
  }
  if (options.edition !== null) {
    writes.push(database.doc(`editions/${editionId}`).set(
      options.edition ?? editionDocument(editionId),
    ))
  }
  if (options.company !== null) {
    writes.push(database.doc(`companies/${COMPANY_ID}`).set(options.company ?? companyDocument()))
  }
  if (options.policy !== null) {
    writes.push(database.doc(`editions/${editionId}/settings/participantIdentity`).set(
      options.policy ?? policyDocument(editionId),
    ))
  }
  await Promise.all(writes)
}

async function seedPendingRequest(
  requestId = 'request-a',
  requestedName = REQUESTED_NAME,
  uid = UID,
  editionId = EDITION_ID,
) {
  const request = companyRequestDocument(requestId, requestedName, 'PENDING', uid, editionId)
  await Promise.all([
    database.doc(request.path).set(request.data),
    database.doc(`editions/${editionId}/companyRequestReservations/${uid}`).set(
      reservationDocument(requestId, requestedName, uid, editionId),
    ),
  ])
  return requestId
}

function submit(uid = UID, editionId = EDITION_ID, requestedName = REQUESTED_NAME) {
  return submitCompanyRequest(callableRequest(uid, { editionId, requestedName }))
}

function withdraw(requestId: string, uid = UID, editionId = EDITION_ID) {
  return withdrawCompanyRequest(callableRequest(uid, { editionId, requestId }))
}

function join(uid = UID, editionId = EDITION_ID) {
  return joinEdition(callableRequest(uid, { editionId, companyId: COMPANY_ID }))
}

async function userRequests(uid = UID, editionId = EDITION_ID) {
  return database.collection(`editions/${editionId}/companyRequests`)
    .where('userId', '==', uid)
    .get()
}

async function pendingRequests(uid = UID, editionId = EDITION_ID) {
  const snapshot = await userRequests(uid, editionId)
  return snapshot.docs.filter((document) => document.get('status') === 'PENDING')
}

beforeAll(async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error('Functions integration tests require the Firestore Emulator.')
  }
  app = initializeApp({ projectId: PROJECT_ID }, `company-requests-${Date.now()}`)
  database = getFirestore(app)
  submitCompanyRequest = createSubmitCompanyRequestHandler(database)
  withdrawCompanyRequest = createWithdrawCompanyRequestHandler(database)
  joinEdition = createJoinEditionHandler(database)
})

beforeEach(async () => {
  await Promise.all([
    database.recursiveDelete(database.collection('users')),
    database.recursiveDelete(database.collection('editions')),
    database.recursiveDelete(database.collection('companies')),
  ])
})

afterAll(async () => deleteApp(app))

describe('company request authentication and input', () => {
  it('rejects unauthenticated submission', async () => {
    await expectCode(submitCompanyRequest(callableRequest(null, {
      editionId: EDITION_ID,
      requestedName: REQUESTED_NAME,
    })), 'unauthenticated')
  })

  it('rejects unauthenticated withdrawal', async () => {
    await expectCode(withdrawCompanyRequest(callableRequest(null, {
      editionId: EDITION_ID,
      requestId: 'request-a',
    })), 'unauthenticated')
  })

  it.each([
    [{ requestedName: REQUESTED_NAME }, 'missing editionId'],
    [{ editionId: 'bad/id', requestedName: REQUESTED_NAME }, 'malformed editionId'],
    [{ editionId: EDITION_ID }, 'missing requestedName'],
    [{ editionId: EDITION_ID, requestedName: '', extra: true }, 'extra submission field'],
    [{ editionId: EDITION_ID, requestedName: '   ' }, 'empty requestedName'],
    [{ editionId: EDITION_ID, requestedName: 'x'.repeat(121) }, 'excessive requestedName'],
  ])('rejects invalid submission input: %s (%s)', async (data, _label) => {
    void _label
    await expectCode(submitCompanyRequest(callableRequest(UID, data)), 'invalid-argument')
  })

  it.each([
    [{ requestId: 'request-a' }, 'missing editionId'],
    [{ editionId: EDITION_ID }, 'missing requestId'],
    [{ editionId: EDITION_ID, requestId: 'bad/id' }, 'malformed requestId'],
    [{ editionId: EDITION_ID, requestId: 'request-a', extra: true }, 'extra withdrawal field'],
  ])('rejects invalid withdrawal input: %s (%s)', async (data, _label) => {
    void _label
    await expectCode(withdrawCompanyRequest(callableRequest(UID, data)), 'invalid-argument')
  })

  it('sanitizes unexpected submission and withdrawal backend errors', async () => {
    const failingDatabase = {
      doc: () => {
        throw new Error('sensitive-internal-diagnostic')
      },
    } as unknown as Firestore
    const failingSubmit = createSubmitCompanyRequestHandler(failingDatabase)
    const failingWithdraw = createWithdrawCompanyRequestHandler(failingDatabase)

    await expect(failingSubmit(callableRequest(UID, {
      editionId: EDITION_ID,
      requestedName: REQUESTED_NAME,
    }))).rejects.toMatchObject({
      code: 'internal',
      message: 'Unable to submit the company request at the moment.',
    })
    await expect(failingWithdraw(callableRequest(UID, {
      editionId: EDITION_ID,
      requestId: 'request-a',
    }))).rejects.toMatchObject({
      code: 'internal',
      message: 'Unable to withdraw the company request at the moment.',
    })
  })
})

describe('company request submission eligibility', () => {
  it('rejects a missing global user', async () => {
    await seedFoundation({ user: null })
    await expectCode(submit(), 'not-found')
  })

  it('rejects an inactive global user', async () => {
    await seedFoundation({ user: userDocument(UID, { status: 'SUSPENDED' }) })
    await expectCode(submit(), 'permission-denied')
  })

  it('rejects an incomplete global profile', async () => {
    await seedFoundation({ user: userDocument(UID, { fullName: null, profileCompleted: false }) })
    await expectCode(submit(), 'failed-precondition')
  })

  it('rejects a missing edition', async () => {
    await seedFoundation({ edition: null })
    await expectCode(submit(), 'not-found')
  })

  it('rejects a private edition', async () => {
    await seedFoundation({ edition: editionDocument(EDITION_ID, { isPublic: false }) })
    await expectCode(submit(), 'failed-precondition')
  })

  it('rejects an edition outside REGISTRATION_OPEN', async () => {
    await seedFoundation({ edition: editionDocument(EDITION_ID, { status: 'REGISTRATION_CLOSED' }) })
    await expectCode(submit(), 'failed-precondition')
  })

  it('rejects a participant who already has a membership', async () => {
    await seedFoundation()
    await database.doc(`editions/${EDITION_ID}/memberships/${UID}`).set(membershipDocument())
    await expectCode(submit(), 'failed-precondition')
  })

  it('accepts an eligible participant', async () => {
    await seedFoundation()
    await expect(submit()).resolves.toMatchObject({
      editionId: EDITION_ID,
      requestedName: REQUESTED_NAME,
      status: 'PENDING',
    })
  })
})

describe('company request submission state', () => {
  it('persists the normalized company name from trusted normalization', async () => {
    await seedFoundation()
    const result = await submit(UID, EDITION_ID, '  New   ARTS Collective  ')
    const snapshot = await database.doc(
      `editions/${EDITION_ID}/companyRequests/${result.requestId}`,
    ).get()
    expect(snapshot.data()).toMatchObject({
      requestedName: 'New   ARTS Collective',
      normalizedRequestedName: 'new arts collective',
    })
  })

  it('creates the exact pending state with trusted timestamps', async () => {
    await seedFoundation()
    const result = await submit()
    const data = (await database.doc(
      `editions/${EDITION_ID}/companyRequests/${result.requestId}`,
    ).get()).data()
    expect(data).toMatchObject({
      editionId: EDITION_ID,
      userId: UID,
      status: 'PENDING',
      resolvedCompanyId: null,
      resolvedAt: null,
      resolvedByUid: null,
    })
    expect(data?.createdAt).toBeInstanceOf(Timestamp)
    expect(data?.updatedAt).toBeInstanceOf(Timestamp)
  })

  it('creates the deterministic reservation atomically', async () => {
    await seedFoundation()
    const result = await submit()
    const reservation = (await database.doc(
      `editions/${EDITION_ID}/companyRequestReservations/${UID}`,
    ).get()).data()
    expect(reservation).toMatchObject({
      editionId: EDITION_ID,
      userId: UID,
      requestId: result.requestId,
      normalizedRequestedName: 'new arts collective',
      status: 'PENDING',
    })
    expect(reservation?.createdAt).toBeInstanceOf(Timestamp)
  })

  it('does not create membership or allocator state', async () => {
    await seedFoundation()
    const request = await submit()
    expect(request.status).toBe('PENDING')
    expect((await database.doc(`editions/${EDITION_ID}/memberships/${UID}`).get()).exists).toBe(false)
    expect((await database.doc(
      `editions/${EDITION_ID}/internal/tarangIdAllocator`,
    ).get()).exists).toBe(false)
  })

  it('returns the same pending request for an identical retry', async () => {
    await seedFoundation()
    const first = await submit()
    const second = await submit()
    expect(second).toEqual(first)
    expect((await pendingRequests()).map((request) => request.id)).toEqual([first.requestId])
  })

  it('rejects a different name while a request is pending', async () => {
    await seedFoundation()
    await submit()
    await expectCode(submit(UID, EDITION_ID, 'Different Company'), 'already-exists')
    expect(await pendingRequests()).toHaveLength(1)
  })

  it('preserves terminal history when a new request is submitted', async () => {
    await seedFoundation()
    const historical = companyRequestDocument('request-old', 'Old Company', 'WITHDRAWN')
    await database.doc(historical.path).set(historical.data)
    const current = await submit()
    const history = await userRequests()
    expect(history.docs.map((document) => document.id).sort()).toEqual([
      current.requestId,
      'request-old',
    ].sort())
    expect((await database.doc(historical.path).get()).get('status')).toBe('WITHDRAWN')
  })

  it('directs an active Company Master match to the existing-company join flow', async () => {
    await seedFoundation({
      company: companyDocument(COMPANY_ID, {
        name: REQUESTED_NAME,
        normalizedName: 'new arts collective',
      }),
    })
    await expectCode(submit(), 'already-exists')
    expect(await pendingRequests()).toHaveLength(0)
  })

  it('allows a request when only an inactive normalized Company Master match exists', async () => {
    await seedFoundation({
      company: companyDocument(COMPANY_ID, {
        name: REQUESTED_NAME,
        normalizedName: 'new arts collective',
        status: 'INACTIVE',
      }),
    })
    await expect(submit()).resolves.toMatchObject({ status: 'PENDING' })
  })

  it('fails closed for a malformed reservation', async () => {
    await seedFoundation()
    await database.doc(`editions/${EDITION_ID}/companyRequestReservations/${UID}`).set({
      editionId: EDITION_ID,
      userId: UID,
      requestId: 'request-a',
    })
    await expectCode(submit(), 'failed-precondition')
  })

  it('fails closed when a pending request exists without its reservation', async () => {
    await seedFoundation()
    const pending = companyRequestDocument('request-orphan')
    await database.doc(pending.path).set(pending.data)
    await expectCode(submit(), 'failed-precondition')
    expect(await pendingRequests()).toHaveLength(1)
  })

  it('fails closed when the reservation references a different pending request', async () => {
    await seedFoundation()
    const pending = companyRequestDocument('request-a')
    await Promise.all([
      database.doc(pending.path).set(pending.data),
      database.doc(`editions/${EDITION_ID}/companyRequestReservations/${UID}`).set(
        reservationDocument('request-b'),
      ),
    ])
    await expectCode(submit(), 'failed-precondition')
  })

  it('fails closed when duplicate pending requests exist behind one reservation', async () => {
    await seedFoundation()
    const first = companyRequestDocument('request-a')
    const duplicate = companyRequestDocument('request-b', 'Duplicate Company')
    await Promise.all([
      database.doc(first.path).set(first.data),
      database.doc(duplicate.path).set(duplicate.data),
      database.doc(`editions/${EDITION_ID}/companyRequestReservations/${UID}`).set(
        reservationDocument(first.requestId),
      ),
    ])

    await expectCode(submit(), 'failed-precondition')
    expect(await pendingRequests()).toHaveLength(2)
  })
})

describe('company request withdrawal', () => {
  it('rejects a missing request', async () => {
    await seedFoundation()
    await expectCode(withdraw('request-missing'), 'not-found')
  })

  it('lets the owner withdraw a pending request and records resolution fields', async () => {
    await seedFoundation()
    const requestId = await seedPendingRequest()
    await expect(withdraw(requestId)).resolves.toMatchObject({ requestId, status: 'WITHDRAWN' })
    const data = (await database.doc(
      `editions/${EDITION_ID}/companyRequests/${requestId}`,
    ).get()).data()
    expect(data).toMatchObject({ status: 'WITHDRAWN', resolvedCompanyId: null, resolvedByUid: UID })
    expect(data?.updatedAt).toBeInstanceOf(Timestamp)
    expect(data?.resolvedAt).toBeInstanceOf(Timestamp)
  })

  it('denies cross-user withdrawal', async () => {
    await seedFoundation()
    const requestId = await seedPendingRequest()
    const otherUid = 'participant-b'
    await database.doc(`users/${otherUid}`).set(userDocument(otherUid))
    await expectCode(withdraw(requestId, otherUid), 'permission-denied')
  })

  it('releases only the matching reservation atomically', async () => {
    await seedFoundation()
    const requestId = await seedPendingRequest()
    await withdraw(requestId)
    expect((await database.doc(
      `editions/${EDITION_ID}/companyRequestReservations/${UID}`,
    ).get()).exists).toBe(false)
  })

  it('retains the withdrawn request as history', async () => {
    await seedFoundation()
    const requestId = await seedPendingRequest()
    await withdraw(requestId)
    expect((await database.doc(
      `editions/${EDITION_ID}/companyRequests/${requestId}`,
    ).get()).exists).toBe(true)
  })

  it('is idempotent for valid withdrawn history without a reservation pointing to it', async () => {
    await seedFoundation()
    const requestId = await seedPendingRequest()
    const first = await withdraw(requestId)
    const second = await withdraw(requestId)
    expect(second).toEqual(first)
  })

  it.each(['APPROVED', 'REJECTED'] as const)('does not withdraw a %s request', async (status) => {
    await seedFoundation()
    const resolved = companyRequestDocument('request-resolved', REQUESTED_NAME, status)
    await database.doc(resolved.path).set(resolved.data)
    await expectCode(withdraw(resolved.requestId), 'failed-precondition')
    expect((await database.doc(resolved.path).get()).get('status')).toBe(status)
  })

  it('fails closed when the reservation references another request', async () => {
    await seedFoundation()
    const requestId = await seedPendingRequest()
    await database.doc(`editions/${EDITION_ID}/companyRequestReservations/${UID}`).set(
      reservationDocument('request-other'),
    )
    await expectCode(withdraw(requestId), 'failed-precondition')
    expect((await database.doc(
      `editions/${EDITION_ID}/companyRequests/${requestId}`,
    ).get()).get('status')).toBe('PENDING')
  })

  it('fails closed when a pending request has no reservation', async () => {
    await seedFoundation()
    const pending = companyRequestDocument('request-orphan')
    await database.doc(pending.path).set(pending.data)
    await expectCode(withdraw(pending.requestId), 'failed-precondition')
  })

  it('requires the current user to remain ACTIVE and profile-complete', async () => {
    await seedFoundation()
    const requestId = await seedPendingRequest()
    await database.doc(`users/${UID}`).update({ status: 'SUSPENDED' })
    await expectCode(withdraw(requestId), 'permission-denied')
  })

  it('does not release a newer valid reservation when retrying an old withdrawal', async () => {
    await seedFoundation()
    const oldRequestId = await seedPendingRequest('request-old', 'Old Company')
    await withdraw(oldRequestId)
    const current = await submit()
    await expect(withdraw(oldRequestId)).resolves.toMatchObject({
      requestId: oldRequestId,
      status: 'WITHDRAWN',
    })
    const reservation = await database.doc(
      `editions/${EDITION_ID}/companyRequestReservations/${UID}`,
    ).get()
    expect(reservation.get('requestId')).toBe(current.requestId)
  })
})

describe('company request transaction concurrency', () => {
  it('coalesces concurrent identical submissions into one pending request', async () => {
    await seedFoundation()
    const results = await Promise.all([submit(), submit(), submit()])
    expect(new Set(results.map((result) => result.requestId)).size).toBe(1)
    expect(await pendingRequests()).toHaveLength(1)
  })

  it('allows only one of two concurrently conflicting names to remain pending', async () => {
    await seedFoundation()
    const results = await Promise.allSettled([
      submit(UID, EDITION_ID, 'Company Alpha'),
      submit(UID, EDITION_ID, 'Company Beta'),
    ])
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1)
    expect(await pendingRequests()).toHaveLength(1)
  })

  it('keeps submission and withdrawal races internally consistent', async () => {
    await seedFoundation()
    const initial = await submit()
    await Promise.allSettled([submit(), withdraw(initial.requestId)])

    const pending = await pendingRequests()
    const reservation = await database.doc(
      `editions/${EDITION_ID}/companyRequestReservations/${UID}`,
    ).get()
    expect(pending.length).toBeLessThanOrEqual(1)
    expect(reservation.exists).toBe(pending.length === 1)
    if (reservation.exists) expect(reservation.get('requestId')).toBe(pending[0].id)
  })

  it('keeps withdrawal and a different-name submission race internally consistent', async () => {
    await seedFoundation()
    const initial = await submit()
    await Promise.allSettled([
      withdraw(initial.requestId),
      submit(UID, EDITION_ID, 'Replacement Company'),
    ])

    const pending = await pendingRequests()
    const reservation = await database.doc(
      `editions/${EDITION_ID}/companyRequestReservations/${UID}`,
    ).get()
    expect(pending.length).toBeLessThanOrEqual(1)
    expect(reservation.exists).toBe(pending.length === 1)
    if (reservation.exists) expect(reservation.get('requestId')).toBe(pending[0].id)
  })

  it('keeps reservations independent across editions', async () => {
    await seedFoundation()
    await seedFoundation({ editionId: SECOND_EDITION_ID, user: null })
    const [first, second] = await Promise.all([
      submit(UID, EDITION_ID, 'Edition A Company'),
      submit(UID, SECOND_EDITION_ID, 'Edition B Company'),
    ])
    expect(first.editionId).toBe(EDITION_ID)
    expect(second.editionId).toBe(SECOND_EDITION_ID)
    expect(await pendingRequests(UID, EDITION_ID)).toHaveLength(1)
    expect(await pendingRequests(UID, SECOND_EDITION_ID)).toHaveLength(1)
  })

  it('allows a new pending request after multiple terminal histories', async () => {
    await seedFoundation()
    const terminalRequests = Array.from({ length: 24 }, (_, index) => companyRequestDocument(
      `request-terminal-${index}`,
      `Historical Company ${index}`,
      index % 2 === 0 ? 'WITHDRAWN' : 'REJECTED',
    ))
    await Promise.all(terminalRequests.map((historical) => (
      database.doc(historical.path).set(historical.data)
    )))
    const current = await submit()
    expect(current.status).toBe('PENDING')
    expect((await userRequests()).size).toBe(25)
  })

  it('prevents a concurrent direct join and Other Company request from both succeeding', async () => {
    await seedFoundation()
    const outcomes = await Promise.allSettled([join(), submit()])
    expect(outcomes.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    expect(outcomes.filter((result) => result.status === 'rejected')).toHaveLength(1)

    const membership = await database.doc(`editions/${EDITION_ID}/memberships/${UID}`).get()
    const pending = await pendingRequests()
    const reservation = await database.doc(
      `editions/${EDITION_ID}/companyRequestReservations/${UID}`,
    ).get()
    expect(Number(membership.exists) + Number(pending.length === 1)).toBe(1)
    expect(reservation.exists).toBe(pending.length === 1)
  })

  it('makes joinEdition reject a valid active pending request', async () => {
    await seedFoundation()
    await submit()
    await expectCode(join(), 'failed-precondition')
    expect((await database.doc(`editions/${EDITION_ID}/memberships/${UID}`).get()).exists).toBe(false)
  })

  it('makes joinEdition fail closed for an orphaned pending request', async () => {
    await seedFoundation()
    const pending = companyRequestDocument('request-orphan')
    await database.doc(pending.path).set(pending.data)
    await expectCode(join(), 'failed-precondition')
    expect((await database.doc(`editions/${EDITION_ID}/memberships/${UID}`).get()).exists).toBe(false)
  })

  it('preserves existing-membership retry semantics despite inconsistent request state', async () => {
    await seedFoundation()
    await database.doc(`editions/${EDITION_ID}/memberships/${UID}`).set(membershipDocument())
    const orphan = companyRequestDocument('request-orphan')
    await database.doc(orphan.path).set(orphan.data)

    await expect(join()).resolves.toMatchObject({
      editionId: EDITION_ID,
      userId: UID,
      companyId: COMPANY_ID,
      tarangId: 'TRG26-00001',
    })
  })
})
