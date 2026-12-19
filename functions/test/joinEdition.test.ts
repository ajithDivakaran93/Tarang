import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getFirestore, Timestamp, type Firestore } from 'firebase-admin/firestore'
import type { CallableRequest } from 'firebase-functions/v2/https'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createJoinEditionHandler } from '../src/joinEdition'

const PROJECT_ID = 'demo-tarang-phase1c2a'
const EDITION_ID = 'edition-a'
const COMPANY_ID = 'company-a'
const UID = 'participant-a'

let app: App
let database: Firestore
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
    code: 'tarang-edition',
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

function policyDocument(editionId = EDITION_ID, overrides: Record<string, unknown> = {}) {
  const timestamp = Timestamp.fromMillis(1_700_000_000_000)
  return {
    editionId,
    prefix: 'TRG26',
    sequencePadding: 5,
    startingSequence: 1,
    createdAt: timestamp,
    updatedAt: timestamp,
    ...overrides,
  }
}

function membershipDocument(uid = UID, overrides: Record<string, unknown> = {}) {
  const timestamp = Timestamp.fromMillis(1_700_000_000_000)
  return {
    editionId: EDITION_ID,
    userId: uid,
    tarangId: 'TRG26-00001',
    companyId: COMPANY_ID,
    companyNameSnapshot: 'UST Global',
    createdAt: timestamp,
    updatedAt: timestamp,
    ...overrides,
  }
}

async function seedFoundation(options: {
  uid?: string
  user?: Record<string, unknown> | null
  edition?: Record<string, unknown> | null
  company?: Record<string, unknown> | null
  policy?: Record<string, unknown> | null
} = {}) {
  const uid = options.uid ?? UID
  const writes: Promise<unknown>[] = []
  if (options.user !== null) {
    writes.push(database.doc(`users/${uid}`).set(options.user ?? userDocument(uid)))
  }
  if (options.edition !== null) {
    writes.push(database.doc(`editions/${EDITION_ID}`).set(options.edition ?? editionDocument()))
  }
  if (options.company !== null) {
    writes.push(database.doc(`companies/${COMPANY_ID}`).set(options.company ?? companyDocument()))
  }
  if (options.policy !== null) {
    writes.push(database.doc(`editions/${EDITION_ID}/settings/participantIdentity`).set(
      options.policy ?? policyDocument(),
    ))
  }
  await Promise.all(writes)
}

async function invoke(uid = UID, editionId = EDITION_ID, companyId = COMPANY_ID) {
  return joinEdition(callableRequest(uid, { editionId, companyId }))
}

beforeAll(async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error('Functions integration tests require the Firestore Emulator.')
  }
  app = initializeApp({ projectId: PROJECT_ID }, `join-edition-${Date.now()}`)
  database = getFirestore(app)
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

describe('joinEdition authentication and input', () => {
  it('1. rejects an unauthenticated caller', async () => {
    await expectCode(joinEdition(callableRequest(null, { editionId: EDITION_ID, companyId: COMPANY_ID })), 'unauthenticated')
  })

  it('2. rejects a missing editionId', async () => {
    await expectCode(joinEdition(callableRequest(UID, { companyId: COMPANY_ID })), 'invalid-argument')
  })

  it('3. rejects a malformed editionId', async () => {
    await expectCode(joinEdition(callableRequest(UID, { editionId: 'bad/id', companyId: COMPANY_ID })), 'invalid-argument')
  })

  it('4. rejects a missing companyId', async () => {
    await expectCode(joinEdition(callableRequest(UID, { editionId: EDITION_ID })), 'invalid-argument')
  })

  it('5. rejects a malformed companyId', async () => {
    await expectCode(joinEdition(callableRequest(UID, { editionId: EDITION_ID, companyId: 'bad id' })), 'invalid-argument')
  })

  it('rejects caller-supplied trusted membership fields', async () => {
    await expectCode(joinEdition(callableRequest(UID, {
      editionId: EDITION_ID,
      companyId: COMPANY_ID,
      userId: 'chosen-user',
      tarangId: 'CHOSEN-ID',
    })), 'invalid-argument')
  })

  it('translates unexpected backend failures without leaking internal details', async () => {
    const failingDatabase = {
      doc: (path: string) => ({ path }),
      runTransaction: async () => {
        throw new Error('sensitive-internal-diagnostic')
      },
    } as unknown as Firestore
    const failingHandler = createJoinEditionHandler(failingDatabase)

    await expect(failingHandler(callableRequest(UID, {
      editionId: EDITION_ID,
      companyId: COMPANY_ID,
    }))).rejects.toMatchObject({
      code: 'internal',
      message: 'Unable to join this edition at the moment.',
    })
  })
})

describe('joinEdition global user eligibility', () => {
  it('6. rejects a missing global user', async () => {
    await seedFoundation({ user: null })
    await expectCode(invoke(), 'not-found')
  })

  it('7. rejects an inactive global user', async () => {
    await seedFoundation({ user: userDocument(UID, { status: 'SUSPENDED' }) })
    await expectCode(invoke(), 'permission-denied')
  })

  it('8. rejects an incomplete global profile', async () => {
    await seedFoundation({ user: userDocument(UID, { fullName: null, profileCompleted: false }) })
    await expectCode(invoke(), 'failed-precondition')
  })

  it('9. accepts a valid ACTIVE, profile-complete global user', async () => {
    await seedFoundation()
    await expect(invoke()).resolves.toMatchObject({ userId: UID })
  })
})

describe('joinEdition edition eligibility', () => {
  it('10. rejects a missing edition', async () => {
    await seedFoundation({ edition: null })
    await expectCode(invoke(), 'not-found')
  })

  for (const [number, status] of [
    [11, 'DRAFT'],
    [12, 'CONFIGURATION'],
    [13, 'REGISTRATION_CLOSED'],
    [14, 'LIVE'],
  ] as const) {
    it(`${number}. rejects an edition in ${status}`, async () => {
      await seedFoundation({ edition: editionDocument(EDITION_ID, { status }) })
      await expectCode(invoke(), 'failed-precondition')
    })
  }

  it('15. rejects a private edition', async () => {
    await seedFoundation({ edition: editionDocument(EDITION_ID, { isPublic: false }) })
    await expectCode(invoke(), 'failed-precondition')
  })

  it('16. accepts a public REGISTRATION_OPEN edition', async () => {
    await seedFoundation()
    await expect(invoke()).resolves.toMatchObject({ editionId: EDITION_ID })
  })
})

describe('joinEdition company eligibility', () => {
  it('17. rejects a missing company', async () => {
    await seedFoundation({ company: null })
    await expectCode(invoke(), 'not-found')
  })

  it('18. rejects an inactive company', async () => {
    await seedFoundation({ company: companyDocument(COMPANY_ID, { status: 'INACTIVE' }) })
    await expectCode(invoke(), 'failed-precondition')
  })

  it('19. rejects a malformed company record', async () => {
    await seedFoundation({ company: companyDocument(COMPANY_ID, { normalizedName: 'wrong' }) })
    await expectCode(invoke(), 'failed-precondition')
  })

  it('20. accepts an active company', async () => {
    await seedFoundation()
    await expect(invoke()).resolves.toMatchObject({ companyId: COMPANY_ID })
  })

  it('21. takes companyNameSnapshot from Company Master', async () => {
    await seedFoundation({ company: companyDocument(COMPANY_ID, { name: 'Acme Arts', normalizedName: 'acme arts' }) })
    const result = await invoke()
    expect(result.companyNameSnapshot).toBe('Acme Arts')
    const membership = await database.doc(`editions/${EDITION_ID}/memberships/${UID}`).get()
    expect(membership.get('companyNameSnapshot')).toBe('Acme Arts')
  })
})

describe('joinEdition participant identity policy', () => {
  it('22. rejects a missing participant identity policy', async () => {
    await seedFoundation({ policy: null })
    await expectCode(invoke(), 'failed-precondition')
  })

  it('23. rejects a malformed prefix', async () => {
    await seedFoundation({ policy: policyDocument(EDITION_ID, { prefix: 'trg 26' }) })
    await expectCode(invoke(), 'failed-precondition')
  })

  it('24. rejects malformed sequence padding', async () => {
    await seedFoundation({ policy: policyDocument(EDITION_ID, { sequencePadding: 0 }) })
    await expectCode(invoke(), 'failed-precondition')
  })

  it('25. rejects a malformed starting sequence', async () => {
    await seedFoundation({ policy: policyDocument(EDITION_ID, { sequencePadding: 2, startingSequence: 100 }) })
    await expectCode(invoke(), 'failed-precondition')
  })

  it('26. rejects a policy whose editionId does not match its path', async () => {
    await seedFoundation({ policy: policyDocument('edition-b') })
    await expectCode(invoke(), 'failed-precondition')
  })

  it('rejects a participant identity policy with missing required fields', async () => {
    const malformed = policyDocument()
    delete (malformed as Partial<typeof malformed>).prefix
    await seedFoundation({ policy: malformed })
    await expectCode(invoke(), 'failed-precondition')
  })
})

describe('joinEdition Tarang ID allocation', () => {
  it('27. uses startingSequence for the first allocation', async () => {
    await seedFoundation({ policy: policyDocument(EDITION_ID, { sequencePadding: 3, startingSequence: 7 }) })
    await expect(invoke()).resolves.toMatchObject({ tarangId: 'TRG26-007' })
  })

  it('28. increments the allocator for a subsequent participant', async () => {
    await seedFoundation()
    await invoke()
    const secondUid = 'participant-b'
    await database.doc(`users/${secondUid}`).set(userDocument(secondUid))
    await expect(invoke(secondUid)).resolves.toMatchObject({ tarangId: 'TRG26-00002' })
  })

  it('29. zero pads the sequence to the configured width', async () => {
    await seedFoundation({ policy: policyDocument(EDITION_ID, { sequencePadding: 8, startingSequence: 42 }) })
    await expect(invoke()).resolves.toMatchObject({ tarangId: 'TRG26-00000042' })
  })

  it('30. uses the configured prefix without deriving it from edition data', async () => {
    await seedFoundation({ policy: policyDocument(EDITION_ID, { prefix: 'ARTS' }) })
    await expect(invoke()).resolves.toMatchObject({ tarangId: 'ARTS-00001' })
  })

  it('31. fails closed when the configured padding is exhausted', async () => {
    await seedFoundation({ policy: policyDocument(EDITION_ID, { sequencePadding: 1 }) })
    await database.doc(`editions/${EDITION_ID}/internal/tarangIdAllocator`).set({
      editionId: EDITION_ID,
      nextSequence: 10,
      updatedAt: Timestamp.now(),
    })
    await expectCode(invoke(), 'failed-precondition')
  })

  it('32. uses an existing allocator monotonically and never resets it to startingSequence', async () => {
    await seedFoundation()
    await database.doc(`editions/${EDITION_ID}/internal/tarangIdAllocator`).set({
      editionId: EDITION_ID,
      nextSequence: 7,
      updatedAt: Timestamp.now(),
    })
    await expect(invoke()).resolves.toMatchObject({ tarangId: 'TRG26-00007' })
    const allocator = await database.doc(`editions/${EDITION_ID}/internal/tarangIdAllocator`).get()
    expect(allocator.get('nextSequence')).toBe(8)
  })

  it('keeps IDs unique when prefix, padding and startingSequence change after allocation', async () => {
    await seedFoundation()
    const first = await invoke()

    const secondUid = 'policy-change-b'
    await database.doc(`users/${secondUid}`).set(userDocument(secondUid))
    await database.doc(`editions/${EDITION_ID}/settings/participantIdentity`).set(
      policyDocument(EDITION_ID, { prefix: 'ARTS', sequencePadding: 3, startingSequence: 99 }),
    )
    const second = await invoke(secondUid)

    const thirdUid = 'policy-change-c'
    await database.doc(`users/${thirdUid}`).set(userDocument(thirdUid))
    await database.doc(`editions/${EDITION_ID}/settings/participantIdentity`).set(
      policyDocument(EDITION_ID, { prefix: 'TRG26', sequencePadding: 4, startingSequence: 50 }),
    )
    const third = await invoke(thirdUid)

    expect([first.tarangId, second.tarangId, third.tarangId]).toEqual([
      'TRG26-00001',
      'ARTS-002',
      'TRG26-0003',
    ])
    expect(new Set([first.tarangId, second.tarangId, third.tarangId]).size).toBe(3)
    const allocator = await database.doc(`editions/${EDITION_ID}/internal/tarangIdAllocator`).get()
    expect(allocator.get('nextSequence')).toBe(4)
  })

  it('fails closed when a padding reduction cannot represent the monotonic next sequence', async () => {
    await seedFoundation({ policy: policyDocument(EDITION_ID, { sequencePadding: 2, startingSequence: 9 }) })
    await expect(invoke()).resolves.toMatchObject({ tarangId: 'TRG26-09' })

    const secondUid = 'padding-change-b'
    await database.doc(`users/${secondUid}`).set(userDocument(secondUid))
    await database.doc(`editions/${EDITION_ID}/settings/participantIdentity`).set(
      policyDocument(EDITION_ID, { sequencePadding: 1, startingSequence: 1 }),
    )
    await expectCode(invoke(secondUid), 'failed-precondition')

    const allocator = await database.doc(`editions/${EDITION_ID}/internal/tarangIdAllocator`).get()
    expect(allocator.get('nextSequence')).toBe(10)
  })
})

describe('joinEdition membership creation', () => {
  it('33. writes membership at the authenticated UID path', async () => {
    await seedFoundation()
    await invoke()
    expect((await database.doc(`editions/${EDITION_ID}/memberships/${UID}`).get()).exists).toBe(true)
  })

  it('34. stores userId from callable authentication', async () => {
    await seedFoundation()
    await invoke()
    const membership = await database.doc(`editions/${EDITION_ID}/memberships/${UID}`).get()
    expect(membership.get('userId')).toBe(UID)
  })

  it('35. stores editionId matching the edition path', async () => {
    await seedFoundation()
    await invoke()
    const membership = await database.doc(`editions/${EDITION_ID}/memberships/${UID}`).get()
    expect(membership.get('editionId')).toBe(EDITION_ID)
  })

  it('36. stores trusted server timestamps', async () => {
    await seedFoundation()
    await invoke()
    const data = (await database.doc(`editions/${EDITION_ID}/memberships/${UID}`).get()).data()
    expect(data?.createdAt).toBeInstanceOf(Timestamp)
    expect(data?.updatedAt).toBeInstanceOf(Timestamp)
  })

  it('37. stores the trusted company snapshot with the membership', async () => {
    await seedFoundation()
    await invoke()
    const data = (await database.doc(`editions/${EDITION_ID}/memberships/${UID}`).get()).data()
    expect(data).toMatchObject({ companyId: COMPANY_ID, companyNameSnapshot: 'UST Global' })
  })
})

describe('joinEdition idempotency', () => {
  it('38. returns an existing valid membership for the same company', async () => {
    await seedFoundation()
    await database.doc(`editions/${EDITION_ID}/memberships/${UID}`).set(membershipDocument())
    await expect(invoke()).resolves.toMatchObject({ tarangId: 'TRG26-00001', companyId: COMPANY_ID })
  })

  it('39. does not increment the allocator for a same-company retry', async () => {
    await seedFoundation()
    await invoke()
    await invoke()
    const allocator = await database.doc(`editions/${EDITION_ID}/internal/tarangIdAllocator`).get()
    expect(allocator.get('nextSequence')).toBe(2)
  })

  it('40. rejects a retry that selects a different company', async () => {
    await seedFoundation()
    await invoke()
    await expectCode(invoke(UID, EDITION_ID, 'company-b'), 'already-exists')
  })

  it('41. fails closed for a malformed existing membership', async () => {
    await seedFoundation()
    await database.doc(`editions/${EDITION_ID}/memberships/${UID}`).set(
      membershipDocument(UID, { editionId: 'edition-b' }),
    )
    await expectCode(invoke(), 'failed-precondition')
  })

  it('still requires a currently ACTIVE, profile-complete user for retries', async () => {
    await seedFoundation()
    await invoke()
    await database.doc(`users/${UID}`).update({ status: 'SUSPENDED', updatedAt: Timestamp.now() })

    await expectCode(invoke(), 'permission-denied')
    const allocator = await database.doc(`editions/${EDITION_ID}/internal/tarangIdAllocator`).get()
    expect(allocator.get('nextSequence')).toBe(2)
  })

  it('returns a valid retry without reapplying current edition, company or policy eligibility', async () => {
    await seedFoundation()
    const original = await invoke()
    await Promise.all([
      database.doc(`editions/${EDITION_ID}`).update({
        status: 'REGISTRATION_CLOSED',
        updatedAt: Timestamp.now(),
      }),
      database.doc(`companies/${COMPANY_ID}`).update({
        status: 'INACTIVE',
        updatedAt: Timestamp.now(),
      }),
      database.doc(`editions/${EDITION_ID}/settings/participantIdentity`).delete(),
    ])

    await expect(invoke()).resolves.toEqual(original)
    const allocator = await database.doc(`editions/${EDITION_ID}/internal/tarangIdAllocator`).get()
    expect(allocator.get('nextSequence')).toBe(2)
  })
})

describe('joinEdition transaction concurrency', () => {
  async function seedParticipants(count: number) {
    await seedFoundation()
    const uids = Array.from({ length: count }, (_, index) => `concurrent-${index + 1}`)
    await Promise.all(uids.map((uid) => database.doc(`users/${uid}`).set(userDocument(uid))))
    return uids
  }

  it('42. gives concurrent participants unique Tarang IDs', async () => {
    const uids = await seedParticipants(6)
    const results = await Promise.all(uids.map((uid) => invoke(uid)))
    expect(new Set(results.map((result) => result.tarangId)).size).toBe(uids.length)
  })

  it('43. does not lose allocator increments during concurrent joins', async () => {
    const uids = await seedParticipants(6)
    await Promise.all(uids.map((uid) => invoke(uid)))
    const allocator = await database.doc(`editions/${EDITION_ID}/internal/tarangIdAllocator`).get()
    expect(allocator.get('nextSequence')).toBe(7)
  })

  it('44. creates only one membership and consumes one number for concurrent same-user calls', async () => {
    await seedFoundation()
    const results = await Promise.all([invoke(), invoke(), invoke()])
    expect(new Set(results.map((result) => result.tarangId))).toEqual(new Set(['TRG26-00001']))
    const allocator = await database.doc(`editions/${EDITION_ID}/internal/tarangIdAllocator`).get()
    expect(allocator.get('nextSequence')).toBe(2)
  })

  it('fails closed instead of reinitializing a missing allocator when memberships already exist', async () => {
    await seedFoundation()
    await database.doc(`editions/${EDITION_ID}/memberships/legacy-user`).set(
      membershipDocument('legacy-user'),
    )
    await expectCode(invoke(), 'failed-precondition')
  })
})
