import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getFirestore, Timestamp, type Firestore } from 'firebase-admin/firestore'
import type { CallableRequest } from 'firebase-functions/v2/https'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  companyNameReservationId,
  createCompanyMasterHandler,
  setCompanyMasterStatusHandler,
  updateCompanyMasterHandler,
} from '../src/companyMaster'
import { createResolveCompanyRequestHandler } from '../src/companyRequestResolution'
import { createWithdrawCompanyRequestHandler } from '../src/companyRequests'
import { createJoinEditionHandler } from '../src/joinEdition'

const PROJECT_ID = 'demo-tarang-phase1c2a'
const EDITION_ID = 'edition-a'
const COMPANY_ID = 'company-a'
const SECOND_COMPANY_ID = 'company-b'
const UID = 'participant-a'
const SECOND_UID = 'participant-b'
const ADMIN_UID = 'admin-a'

let app: App
let database: Firestore
let resolveRequest: ReturnType<typeof createResolveCompanyRequestHandler>
let withdrawRequest: ReturnType<typeof createWithdrawCompanyRequestHandler>
let joinEdition: ReturnType<typeof createJoinEditionHandler>
let createCompany: ReturnType<typeof createCompanyMasterHandler>
let updateCompany: ReturnType<typeof updateCompanyMasterHandler>
let setCompanyStatus: ReturnType<typeof setCompanyMasterStatusHandler>

function callableRequest(uid: string | null, data: unknown, admin = false) {
  return {
    auth: uid ? { uid, token: admin ? { admin: true } : {} } : undefined,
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

function editionDocument(overrides: Record<string, unknown> = {}) {
  const timestamp = Timestamp.fromMillis(1_700_000_000_000)
  return {
    id: EDITION_ID,
    name: 'Tarang Edition',
    code: 'edition-a',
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

function companyDocument(
  companyId = COMPANY_ID,
  name = 'UST Global',
  overrides: Record<string, unknown> = {},
) {
  const timestamp = Timestamp.fromMillis(1_700_000_000_000)
  return {
    id: companyId,
    name,
    normalizedName: name.trim().toLowerCase().replace(/\s+/g, ' '),
    shortName: null,
    status: 'ACTIVE',
    website: null,
    createdAt: timestamp,
    updatedAt: timestamp,
    ...overrides,
  }
}

function policyDocument(overrides: Record<string, unknown> = {}) {
  const timestamp = Timestamp.fromMillis(1_700_000_000_000)
  return {
    editionId: EDITION_ID,
    prefix: 'TRG26',
    sequencePadding: 5,
    startingSequence: 1,
    createdAt: timestamp,
    updatedAt: timestamp,
    ...overrides,
  }
}

function requestDocument(
  requestId: string,
  uid = UID,
  requestedName = 'New Arts Collective',
  overrides: Record<string, unknown> = {},
) {
  const timestamp = Timestamp.fromMillis(1_700_000_000_000)
  return {
    path: `editions/${EDITION_ID}/companyRequests/${requestId}`,
    data: {
      editionId: EDITION_ID,
      userId: uid,
      requestedName,
      normalizedRequestedName: requestedName.trim().toLowerCase().replace(/\s+/g, ' '),
      status: 'PENDING',
      resolutionDecision: null,
      resolvedCompanyId: null,
      createdAt: timestamp,
      updatedAt: timestamp,
      resolvedAt: null,
      resolvedByUid: null,
      ...overrides,
    },
  }
}

function reservationDocument(requestId: string, uid = UID, requestedName = 'New Arts Collective') {
  return {
    editionId: EDITION_ID,
    userId: uid,
    requestId,
    normalizedRequestedName: requestedName.trim().toLowerCase().replace(/\s+/g, ' '),
    status: 'PENDING',
    createdAt: Timestamp.fromMillis(1_700_000_000_000),
  }
}

async function seedPending(
  requestId = 'request-a',
  uid = UID,
  requestedName = 'New Arts Collective',
) {
  const request = requestDocument(requestId, uid, requestedName)
  await Promise.all([
    database.doc(request.path).set(request.data),
    database.doc(`editions/${EDITION_ID}/companyRequestReservations/${uid}`).set(
      reservationDocument(requestId, uid, requestedName),
    ),
  ])
  return requestId
}

async function seedFoundation() {
  await Promise.all([
    database.doc(`users/${UID}`).set(userDocument()),
    database.doc(`editions/${EDITION_ID}`).set(editionDocument()),
    database.doc(`editions/${EDITION_ID}/settings/participantIdentity`).set(policyDocument()),
    database.doc(`companies/${COMPANY_ID}`).set(companyDocument()),
  ])
  await seedPending()
}

function resolve(
  decision: 'APPROVE_EXISTING' | 'APPROVE_NEW' | 'REJECT',
  options: { requestId?: string; companyId?: string; adminUid?: string; admin?: boolean } = {},
) {
  const data: Record<string, unknown> = {
    editionId: EDITION_ID,
    requestId: options.requestId ?? 'request-a',
    decision,
  }
  if (decision === 'APPROVE_EXISTING') data.companyId = options.companyId ?? COMPANY_ID
  return resolveRequest(callableRequest(
    options.adminUid ?? ADMIN_UID,
    data,
    options.admin ?? true,
  ))
}

function withdraw(requestId = 'request-a') {
  return withdrawRequest(callableRequest(UID, { editionId: EDITION_ID, requestId }))
}

function join(uid = UID, companyId = COMPANY_ID) {
  return joinEdition(callableRequest(uid, { editionId: EDITION_ID, companyId }))
}

function createMaster(name: string, adminUid = ADMIN_UID) {
  return createCompany(callableRequest(adminUid, {
    name,
    shortName: '',
    website: '',
  }, true))
}

function updateMaster(companyId: string, name: string) {
  return updateCompany(callableRequest(ADMIN_UID, {
    companyId,
    name,
    shortName: '',
    website: '',
  }, true))
}

beforeAll(async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error('Functions integration tests require the Firestore Emulator.')
  }
  app = initializeApp({ projectId: PROJECT_ID }, `company-resolution-${Date.now()}`)
  database = getFirestore(app)
  resolveRequest = createResolveCompanyRequestHandler(database)
  withdrawRequest = createWithdrawCompanyRequestHandler(database)
  joinEdition = createJoinEditionHandler(database)
  createCompany = createCompanyMasterHandler(database)
  updateCompany = updateCompanyMasterHandler(database)
  setCompanyStatus = setCompanyMasterStatusHandler(database)
})

beforeEach(async () => {
  await Promise.all([
    database.recursiveDelete(database.collection('users')),
    database.recursiveDelete(database.collection('editions')),
    database.recursiveDelete(database.collection('companies')),
    database.recursiveDelete(database.collection('companyNameReservations')),
  ])
})

afterAll(async () => deleteApp(app))

describe('resolveCompanyRequest authorization and input', () => {
  it('rejects unauthenticated and non-admin callers', async () => {
    const data = { editionId: EDITION_ID, requestId: 'request-a', decision: 'REJECT' }
    await expectCode(resolveRequest(callableRequest(null, data)), 'unauthenticated')
    await expectCode(resolve('REJECT', { admin: false }), 'permission-denied')
  })

  it.each([
    { requestId: 'request-a', decision: 'REJECT' },
    { editionId: EDITION_ID, decision: 'REJECT' },
    { editionId: EDITION_ID, requestId: 'request-a', decision: 'UNKNOWN' },
    { editionId: EDITION_ID, requestId: 'request-a', decision: 'REJECT', companyId: COMPANY_ID },
    { editionId: EDITION_ID, requestId: 'request-a', decision: 'APPROVE_EXISTING' },
    { editionId: EDITION_ID, requestId: 'request-a', decision: 'APPROVE_NEW', companyId: COMPANY_ID },
  ])('rejects malformed or over-posted input %#', async (data) => {
    await expectCode(resolveRequest(callableRequest(ADMIN_UID, data, true)), 'invalid-argument')
  })
})

describe('approval and rejection behavior', () => {
  it('approves against an active existing company and records the audit trail', async () => {
    await seedFoundation()
    const result = await resolve('APPROVE_EXISTING')
    expect(result).toMatchObject({
      status: 'APPROVED',
      decision: 'APPROVE_EXISTING',
      resolvedCompanyId: COMPANY_ID,
      tarangId: 'TRG26-00001',
    })
    const request = (await database.doc(
      `editions/${EDITION_ID}/companyRequests/request-a`,
    ).get()).data()
    expect(request).toMatchObject({
      status: 'APPROVED',
      resolutionDecision: 'APPROVE_EXISTING',
      resolvedCompanyId: COMPANY_ID,
      resolvedByUid: ADMIN_UID,
    })
    expect(request?.resolvedAt).toBeInstanceOf(Timestamp)
    expect((await database.doc(
      `editions/${EDITION_ID}/companyRequestReservations/${UID}`,
    ).get()).exists).toBe(false)
    expect((await database.doc(
      `companyNameReservations/${companyNameReservationId('ust global')}`,
    ).get()).get('companyId')).toBe(COMPANY_ID)
  })

  it('stores the canonical Company Master display name in membership', async () => {
    await seedFoundation()
    await resolve('APPROVE_EXISTING')
    const membership = (await database.doc(
      `editions/${EDITION_ID}/memberships/${UID}`,
    ).get()).data()
    expect(membership).toMatchObject({ companyId: COMPANY_ID, companyNameSnapshot: 'UST Global' })
  })

  it('creates a new active Company Master and membership atomically', async () => {
    await seedFoundation()
    const resolution = await resolve('APPROVE_NEW')
    const company = (await database.doc(`companies/${resolution.resolvedCompanyId}`).get()).data()
    expect(company).toMatchObject({
      id: resolution.resolvedCompanyId,
      name: 'New Arts Collective',
      normalizedName: 'new arts collective',
      status: 'ACTIVE',
    })
    const membership = (await database.doc(
      `editions/${EDITION_ID}/memberships/${UID}`,
    ).get()).data()
    expect(membership).toMatchObject({
      companyId: resolution.resolvedCompanyId,
      companyNameSnapshot: 'New Arts Collective',
    })
  })

  it('requires APPROVE_EXISTING when the normalized Company Master name already exists', async () => {
    await seedFoundation()
    await database.doc(`companies/${SECOND_COMPANY_ID}`).set(
      companyDocument(SECOND_COMPANY_ID, 'New Arts Collective'),
    )
    await expectCode(resolve('APPROVE_NEW'), 'already-exists')
    expect((await database.doc(`editions/${EDITION_ID}/memberships/${UID}`).get()).exists).toBe(false)
  })

  it('rejects a request without creating company, membership or allocator state', async () => {
    await seedFoundation()
    const companyCount = (await database.collection('companies').get()).size
    await expect(resolve('REJECT')).resolves.toMatchObject({
      status: 'REJECTED',
      decision: 'REJECT',
      resolvedCompanyId: null,
      tarangId: null,
    })
    expect((await database.collection('companies').get()).size).toBe(companyCount)
    expect((await database.doc(`editions/${EDITION_ID}/memberships/${UID}`).get()).exists).toBe(false)
    expect((await database.doc(
      `editions/${EDITION_ID}/internal/tarangIdAllocator`,
    ).get()).exists).toBe(false)
  })

  it('allows rejection after registration closes and when the participant is inactive', async () => {
    await seedFoundation()
    await Promise.all([
      database.doc(`editions/${EDITION_ID}`).update({ status: 'REGISTRATION_CLOSED' }),
      database.doc(`users/${UID}`).update({ status: 'SUSPENDED' }),
    ])
    await expect(resolve('REJECT')).resolves.toMatchObject({ status: 'REJECTED' })
  })

  it('fails approval when participant, edition, company or identity state is ineligible', async () => {
    await seedFoundation()
    await database.doc(`users/${UID}`).update({ status: 'SUSPENDED' })
    await expectCode(resolve('APPROVE_EXISTING'), 'permission-denied')

    await database.doc(`users/${UID}`).update({ status: 'ACTIVE' })
    await database.doc(`editions/${EDITION_ID}`).update({ status: 'REGISTRATION_CLOSED' })
    await expectCode(resolve('APPROVE_EXISTING'), 'failed-precondition')

    await database.doc(`editions/${EDITION_ID}`).update({ status: 'REGISTRATION_OPEN' })
    await database.doc(`companies/${COMPANY_ID}`).update({ status: 'INACTIVE' })
    await expectCode(resolve('APPROVE_EXISTING'), 'failed-precondition')

    await database.doc(`companies/${COMPANY_ID}`).update({ status: 'ACTIVE' })
    await database.doc(`editions/${EDITION_ID}/settings/participantIdentity`).delete()
    await expectCode(resolve('APPROVE_EXISTING'), 'failed-precondition')
  })

  it('fails approval for a missing participant or an existing membership', async () => {
    await seedFoundation()
    await database.doc(`users/${UID}`).delete()
    await expectCode(resolve('APPROVE_EXISTING'), 'not-found')

    await database.doc(`users/${UID}`).set(userDocument())
    const timestamp = Timestamp.now()
    await database.doc(`editions/${EDITION_ID}/memberships/${UID}`).set({
      editionId: EDITION_ID,
      userId: UID,
      tarangId: 'TRG26-00009',
      companyId: COMPANY_ID,
      companyNameSnapshot: 'UST Global',
      createdAt: timestamp,
      updatedAt: timestamp,
    })
    await expectCode(resolve('APPROVE_EXISTING'), 'failed-precondition')
  })

  it('does not resolve withdrawn or malformed pending state', async () => {
    await seedFoundation()
    await withdraw()
    await expectCode(resolve('APPROVE_EXISTING'), 'failed-precondition')

    await seedPending('request-b')
    await database.doc(`editions/${EDITION_ID}/companyRequestReservations/${UID}`).delete()
    await expectCode(resolve('REJECT', { requestId: 'request-b' }), 'failed-precondition')
  })

  it('fails closed for duplicate pending request corruption', async () => {
    await seedFoundation()
    const duplicate = requestDocument('request-b')
    await database.doc(duplicate.path).set(duplicate.data)
    await expectCode(resolve('REJECT'), 'failed-precondition')
  })

  it('fails closed for a malformed reservation', async () => {
    await seedFoundation()
    await database.doc(`editions/${EDITION_ID}/companyRequestReservations/${UID}`).set({
      editionId: EDITION_ID,
      userId: UID,
      requestId: 'request-a',
    })
    await expectCode(resolve('REJECT'), 'failed-precondition')
  })

  it('fails closed on sequence exhaustion without partial writes', async () => {
    await seedFoundation()
    await Promise.all([
      database.doc(`editions/${EDITION_ID}/settings/participantIdentity`).set(
        policyDocument({ sequencePadding: 1, startingSequence: 9 }),
      ),
      database.doc(`editions/${EDITION_ID}/internal/tarangIdAllocator`).set({
        editionId: EDITION_ID,
        nextSequence: 10,
        updatedAt: Timestamp.now(),
      }),
    ])
    await expectCode(resolve('APPROVE_EXISTING'), 'failed-precondition')
    expect((await database.doc(`editions/${EDITION_ID}/memberships/${UID}`).get()).exists).toBe(false)
    expect((await database.doc(
      `editions/${EDITION_ID}/companyRequests/request-a`,
    ).get()).get('status')).toBe('PENDING')
  })
})

describe('resolution idempotency', () => {
  it('returns an identical approved resolution without reallocating', async () => {
    await seedFoundation()
    const first = await resolve('APPROVE_EXISTING')
    const second = await resolve('APPROVE_EXISTING', { adminUid: 'admin-b' })
    expect(second).toEqual(first)
    expect((await database.doc(
      `editions/${EDITION_ID}/internal/tarangIdAllocator`,
    ).get()).get('nextSequence')).toBe(2)
    expect((await database.doc(
      `editions/${EDITION_ID}/companyRequests/request-a`,
    ).get()).get('resolvedByUid')).toBe(ADMIN_UID)
  })

  it('returns an identical new-company approval without creating another company', async () => {
    await seedFoundation()
    const first = await resolve('APPROVE_NEW')
    const second = await resolve('APPROVE_NEW', { adminUid: 'admin-b' })
    expect(second).toEqual(first)
    expect((await database.collection('companies').get()).size).toBe(2)
  })

  it('returns an identical rejection without rewriting the resolver', async () => {
    await seedFoundation()
    await resolve('REJECT')
    await expect(resolve('REJECT', { adminUid: 'admin-b' })).resolves.toMatchObject({
      status: 'REJECTED',
    })
    expect((await database.doc(
      `editions/${EDITION_ID}/companyRequests/request-a`,
    ).get()).get('resolvedByUid')).toBe(ADMIN_UID)
  })

  it('rejects conflicting terminal resolution attempts', async () => {
    await seedFoundation()
    await resolve('APPROVE_EXISTING')
    await expectCode(resolve('REJECT'), 'already-exists')
    await expectCode(resolve('APPROVE_EXISTING', { companyId: SECOND_COMPANY_ID }), 'already-exists')
  })

  it('fails closed for malformed historical approval', async () => {
    await seedFoundation()
    await database.doc(`editions/${EDITION_ID}/companyRequests/request-a`).update({
      status: 'APPROVED',
      resolutionDecision: 'APPROVE_EXISTING',
      resolvedCompanyId: COMPANY_ID,
      resolvedAt: Timestamp.now(),
      resolvedByUid: ADMIN_UID,
    })
    await expectCode(resolve('APPROVE_EXISTING'), 'failed-precondition')
  })
})

describe('global Company Master uniqueness', () => {
  it('coalesces no writes and permits only one concurrent normalized-name creation', async () => {
    const outcomes = await Promise.allSettled([
      createMaster('  Acme   Arts  '),
      createMaster('ACME ARTS', 'admin-b'),
    ])
    expect(outcomes.filter((outcome) => outcome.status === 'fulfilled')).toHaveLength(1)
    expect((await database.collection('companies').get()).size).toBe(1)
    expect((await database.collection('companyNameReservations').get()).size).toBe(1)
  })

  it('prevents rename collisions and retains names while inactive', async () => {
    const first = await createMaster('Company One')
    const second = await createMaster('Company Two')
    await expectCode(updateMaster(second.companyId, ' company   one '), 'already-exists')
    await setCompanyStatus(callableRequest(ADMIN_UID, {
      companyId: first.companyId,
      status: 'INACTIVE',
    }, true))
    await expectCode(createMaster('COMPANY ONE'), 'already-exists')
  })

  it('releases the old normalized name after a successful rename', async () => {
    const original = await createMaster('Original Name')
    await updateMaster(original.companyId, 'Renamed Company')
    await expect(createMaster(' original   name ')).resolves.toEqual({
      companyId: expect.any(String),
    })
  })

  it('fails closed for duplicate legacy Company Master records', async () => {
    await Promise.all([
      database.doc('companies/legacy-a').set(companyDocument('legacy-a', 'Legacy Duplicate')),
      database.doc('companies/legacy-b').set(companyDocument('legacy-b', ' legacy   duplicate ')),
    ])
    await expectCode(updateMaster('legacy-a', 'Legacy Duplicate'), 'failed-precondition')
    await expectCode(createMaster('LEGACY DUPLICATE'), 'already-exists')
  })

  it('backfills a reservation for one unambiguous legacy company', async () => {
    await database.doc(`companies/${COMPANY_ID}`).set(companyDocument())
    await updateMaster(COMPANY_ID, 'UST Global')
    const reservation = await database.doc(
      `companyNameReservations/${companyNameReservationId('ust global')}`,
    ).get()
    expect(reservation.data()).toMatchObject({
      normalizedName: 'ust global',
      companyId: COMPANY_ID,
    })
  })

  it('allows only one winner when company creation races with rename', async () => {
    const existing = await createMaster('Source Company')
    const outcomes = await Promise.allSettled([
      updateMaster(existing.companyId, 'Shared Target'),
      createMaster(' shared   target ', 'admin-b'),
    ])
    expect(outcomes.filter((outcome) => outcome.status === 'fulfilled')).toHaveLength(1)
    const matching = await database.collection('companies')
      .where('normalizedName', '==', 'shared target')
      .get()
    expect(matching.size).toBe(1)
  })
})

describe('resolution concurrency', () => {
  it('handles two admins approving the same request without duplicate allocation', async () => {
    await seedFoundation()
    const results = await Promise.all([
      resolve('APPROVE_EXISTING'),
      resolve('APPROVE_EXISTING', { adminUid: 'admin-b' }),
    ])
    expect(new Set(results.map((item) => item.tarangId)).size).toBe(1)
    expect((await database.collection(`editions/${EDITION_ID}/memberships`).get()).size).toBe(1)
  })

  it('allows only one terminal outcome when approval races with withdrawal', async () => {
    await seedFoundation()
    const outcomes = await Promise.allSettled([resolve('APPROVE_EXISTING'), withdraw()])
    expect(outcomes.filter((outcome) => outcome.status === 'fulfilled')).toHaveLength(1)
    const status = (await database.doc(
      `editions/${EDITION_ID}/companyRequests/request-a`,
    ).get()).get('status')
    expect(['APPROVED', 'WITHDRAWN']).toContain(status)
  })

  it('allows only one terminal outcome when approval races with rejection', async () => {
    await seedFoundation()
    const outcomes = await Promise.allSettled([
      resolve('APPROVE_EXISTING'),
      resolve('REJECT', { adminUid: 'admin-b' }),
    ])
    expect(outcomes.filter((outcome) => outcome.status === 'fulfilled')).toHaveLength(1)
    expect(['APPROVED', 'REJECTED']).toContain((await database.doc(
      `editions/${EDITION_ID}/companyRequests/request-a`,
    ).get()).get('status'))
  })

  it('prevents two requests from creating the same normalized company', async () => {
    await Promise.all([
      database.doc(`users/${UID}`).set(userDocument()),
      database.doc(`users/${SECOND_UID}`).set(userDocument(SECOND_UID)),
      database.doc(`editions/${EDITION_ID}`).set(editionDocument()),
      database.doc(`editions/${EDITION_ID}/settings/participantIdentity`).set(policyDocument()),
    ])
    await Promise.all([
      seedPending('request-a', UID, 'Shared New Company'),
      seedPending('request-b', SECOND_UID, ' shared   new company '),
    ])
    const outcomes = await Promise.allSettled([
      resolve('APPROVE_NEW'),
      resolve('APPROVE_NEW', { requestId: 'request-b', adminUid: 'admin-b' }),
    ])
    expect(outcomes.filter((outcome) => outcome.status === 'fulfilled')).toHaveLength(1)
    expect((await database.collection('companies')
      .where('normalizedName', '==', 'shared new company').get()).size).toBe(1)
  })

  it('coordinates approval with direct join and preserves one membership', async () => {
    await seedFoundation()
    const outcomes = await Promise.allSettled([resolve('APPROVE_EXISTING'), join()])
    expect(outcomes.filter((outcome) => outcome.status === 'fulfilled')).toHaveLength(1)
    expect((await database.collection(`editions/${EDITION_ID}/memberships`).get()).size).toBe(1)
  })

  it('allocates unique IDs across concurrent approval and joinEdition', async () => {
    await seedFoundation()
    await database.doc(`users/${SECOND_UID}`).set(userDocument(SECOND_UID))
    const [approval, joining] = await Promise.all([
      resolve('APPROVE_EXISTING'),
      join(SECOND_UID),
    ])
    expect(new Set([approval.tarangId, joining.tarangId]).size).toBe(2)
    expect((await database.doc(
      `editions/${EDITION_ID}/internal/tarangIdAllocator`,
    ).get()).get('nextSequence')).toBe(3)
  })

  it('allocates unique IDs for different requests in the same edition', async () => {
    await seedFoundation()
    await Promise.all([
      database.doc(`users/${SECOND_UID}`).set(userDocument(SECOND_UID)),
      seedPending('request-b', SECOND_UID, 'Second Request Company'),
    ])
    const results = await Promise.all([
      resolve('APPROVE_EXISTING'),
      resolve('APPROVE_EXISTING', { requestId: 'request-b', adminUid: 'admin-b' }),
    ])
    expect(new Set(results.map((item) => item.tarangId)).size).toBe(2)
  })

  it('keeps allocation monotonic when identity policy formatting changes', async () => {
    await seedFoundation()
    const first = await resolve('APPROVE_EXISTING')
    await Promise.all([
      database.doc(`users/${SECOND_UID}`).set(userDocument(SECOND_UID)),
      seedPending('request-b', SECOND_UID, 'Second Request Company'),
      database.doc(`editions/${EDITION_ID}/settings/participantIdentity`).set(
        policyDocument({ prefix: 'NEXT', sequencePadding: 6, startingSequence: 1 }),
      ),
    ])
    const second = await resolve('APPROVE_EXISTING', {
      requestId: 'request-b',
      adminUid: 'admin-b',
    })
    expect(first.tarangId).toBe('TRG26-00001')
    expect(second.tarangId).toBe('NEXT-000002')
  })
})
