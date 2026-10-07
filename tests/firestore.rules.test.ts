import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, Timestamp, updateDoc, where } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'

const PROJECT_ID = 'demo-tarang-phase1b'
const OWNER_UID = 'owner-user'
const OTHER_UID = 'other-user'
const OWNER_PHONE = '+919876543210'

let environment: RulesTestEnvironment

function authenticatedDb(uid: string, phoneNumber: string) {
  return environment.authenticatedContext(uid, { phone_number: phoneNumber }).firestore()
}

function adminDb() {
  return environment.authenticatedContext('admin-user', { admin: true, phone_number: '+919111111111' }).firestore()
}

function userDocument(uid: string, overrides: Record<string, unknown> = {}) {
  const createdAt = Timestamp.fromMillis(1_700_000_000_000)
  return {
    uid,
    mobileE164: OWNER_PHONE,
    mobileVerified: true,
    fullName: null,
    email: null,
    status: 'ACTIVE',
    profileCompleted: false,
    createdAt,
    updatedAt: createdAt,
    ...overrides,
  }
}

async function seedOwner() {
  await environment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'users', OWNER_UID), userDocument(OWNER_UID))
  })
}

function editionDocument(id: string, overrides: Record<string, unknown> = {}) {
  const createdAt = Timestamp.fromMillis(1_700_000_000_000)
  return {
    id,
    name: 'Tarang 2027',
    code: 'tarang-2027',
    seasonLabel: 'Season 4',
    status: 'DRAFT',
    startDate: null,
    endDate: null,
    registrationOpenAt: null,
    registrationCloseAt: null,
    isPublic: false,
    isFeatured: false,
    branding: { title: null, subtitle: null, logoUrl: null },
    featureFlags: { companyPortal: false, submissions: false, whatsapp: false, certificates: false, publicLeaderboard: false, qr: false },
    createdAt,
    updatedAt: createdAt,
    ...overrides,
  }
}

function companyDocument(id: string, overrides: Record<string, unknown> = {}) {
  const createdAt = Timestamp.fromMillis(1_700_000_000_000)
  return {
    id,
    name: 'UST Global',
    normalizedName: 'ust global',
    shortName: 'UST',
    status: 'ACTIVE',
    website: 'https://www.ust.com',
    createdAt,
    updatedAt: createdAt,
    ...overrides,
  }
}

async function seedFoundationData() {
  await environment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'editions', 'public-edition'), editionDocument('public-edition', { isPublic: true }))
    await setDoc(doc(context.firestore(), 'editions', 'private-edition'), editionDocument('private-edition'))
    await setDoc(doc(context.firestore(), 'companies', 'active-company'), companyDocument('active-company'))
    await setDoc(doc(context.firestore(), 'companies', 'inactive-company'), companyDocument('inactive-company', { name: 'Legacy Company', normalizedName: 'legacy company', status: 'INACTIVE' }))
  })
}

beforeAll(async () => {
  environment = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: readFileSync(resolve('firestore.rules'), 'utf8') },
  })
})

beforeEach(async () => environment.clearFirestore())
afterAll(async () => environment.cleanup())

describe('users/{uid} security rules', () => {
  it('allows an authenticated user to create the constrained initial record', async () => {
    const database = authenticatedDb(OWNER_UID, OWNER_PHONE)
    await assertSucceeds(setDoc(doc(database, 'users', OWNER_UID), userDocument(OWNER_UID, { createdAt: serverTimestamp(), updatedAt: serverTimestamp() })))
  })

  it('allows an owner to read their profile', async () => {
    await seedOwner()
    await assertSucceeds(getDoc(doc(authenticatedDb(OWNER_UID, OWNER_PHONE), 'users', OWNER_UID)))
  })

  it('denies cross-user reads', async () => {
    await seedOwner()
    await assertFails(getDoc(doc(authenticatedDb(OTHER_UID, '+919123456789'), 'users', OWNER_UID)))
  })

  it('denies changing the verified mobile number', async () => {
    await seedOwner()
    await assertFails(updateDoc(doc(authenticatedDb(OWNER_UID, OWNER_PHONE), 'users', OWNER_UID), { mobileE164: '+919999999999', updatedAt: serverTimestamp() }))
  })

  it('denies changing account status', async () => {
    await seedOwner()
    await assertFails(updateDoc(doc(authenticatedDb(OWNER_UID, OWNER_PHONE), 'users', OWNER_UID), { status: 'SUSPENDED', updatedAt: serverTimestamp() }))
  })

  it('denies changing createdAt', async () => {
    await seedOwner()
    await assertFails(updateDoc(doc(authenticatedDb(OWNER_UID, OWNER_PHONE), 'users', OWNER_UID), { createdAt: serverTimestamp(), updatedAt: serverTimestamp() }))
  })

  it('denies unauthorized extra fields', async () => {
    await seedOwner()
    await assertFails(updateDoc(doc(authenticatedDb(OWNER_UID, OWNER_PHONE), 'users', OWNER_UID), { roles: ['admin'], updatedAt: serverTimestamp() }))
  })

  it('allows the owner to complete allowed profile fields', async () => {
    await seedOwner()
    await assertSucceeds(updateDoc(doc(authenticatedDb(OWNER_UID, OWNER_PHONE), 'users', OWNER_UID), { fullName: 'Ajith Divakaran', email: 'ajith@example.com', profileCompleted: true, updatedAt: serverTimestamp() }))
  })

  it('keeps unrelated collections denied', async () => {
    const database = authenticatedDb(OWNER_UID, OWNER_PHONE)
    await assertFails(setDoc(doc(database, 'events', 'event-a'), { name: 'Not allowed' }))
  })
})

describe('editions security rules', () => {
  it('allows public edition reads and denies private edition reads to non-admins', async () => {
    await seedFoundationData()
    const publicDatabase = environment.unauthenticatedContext().firestore()
    const participantDatabase = authenticatedDb(OWNER_UID, OWNER_PHONE)
    await assertSucceeds(getDoc(doc(publicDatabase, 'editions', 'public-edition')))
    await assertFails(getDoc(doc(participantDatabase, 'editions', 'private-edition')))
    await assertSucceeds(getDocs(query(collection(publicDatabase, 'editions'), where('isPublic', '==', true))))
  })

  it('denies non-admin edition writes', async () => {
    const database = authenticatedDb(OWNER_UID, OWNER_PHONE)
    await assertFails(setDoc(doc(database, 'editions', 'edition-a'), editionDocument('edition-a', { createdAt: serverTimestamp(), updatedAt: serverTimestamp() })))
  })

  it('allows admin creation and only the next lifecycle transition', async () => {
    const database = adminDb()
    await assertSucceeds(setDoc(doc(database, 'editions', 'edition-a'), editionDocument('edition-a', { createdAt: serverTimestamp(), updatedAt: serverTimestamp() })))
    await assertSucceeds(updateDoc(doc(database, 'editions', 'edition-a'), { status: 'CONFIGURATION', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(doc(database, 'editions', 'edition-a'), { status: 'LIVE', updatedAt: serverTimestamp() }))
  })

  it('keeps edition codes immutable', async () => {
    await seedFoundationData()
    await assertFails(updateDoc(doc(adminDb(), 'editions', 'private-edition'), { code: 'changed-code', updatedAt: serverTimestamp() }))
  })
})

describe('companies security rules', () => {
  it('allows authenticated active-company reads but hides inactive companies', async () => {
    await seedFoundationData()
    const database = authenticatedDb(OWNER_UID, OWNER_PHONE)
    await assertSucceeds(getDoc(doc(database, 'companies', 'active-company')))
    await assertFails(getDoc(doc(database, 'companies', 'inactive-company')))
    await assertSucceeds(getDocs(query(collection(database, 'companies'), where('status', '==', 'ACTIVE'))))
  })

  it('does not expose Company Master to unauthenticated users', async () => {
    await seedFoundationData()
    await assertFails(getDoc(doc(environment.unauthenticatedContext().firestore(), 'companies', 'active-company')))
  })

  it('allows admins to read inactive companies', async () => {
    await seedFoundationData()
    await assertSucceeds(getDoc(doc(adminDb(), 'companies', 'inactive-company')))
  })

  it('denies non-admin company writes and allows constrained admin writes', async () => {
    const participantDatabase = authenticatedDb(OWNER_UID, OWNER_PHONE)
    await assertFails(setDoc(doc(participantDatabase, 'companies', 'company-a'), companyDocument('company-a', { createdAt: serverTimestamp(), updatedAt: serverTimestamp() })))
    await assertSucceeds(setDoc(doc(adminDb(), 'companies', 'company-a'), companyDocument('company-a', { createdAt: serverTimestamp(), updatedAt: serverTimestamp() })))
  })

  it('denies company deletion even to admins', async () => {
    await seedFoundationData()
    await assertFails(deleteDoc(doc(adminDb(), 'companies', 'active-company')))
  })
})
