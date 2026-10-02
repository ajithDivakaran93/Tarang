import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { doc, getDoc, serverTimestamp, setDoc, Timestamp, updateDoc } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'

const PROJECT_ID = 'demo-tarang-phase1a'
const OWNER_UID = 'owner-user'
const OTHER_UID = 'other-user'
const OWNER_PHONE = '+919876543210'

let environment: RulesTestEnvironment

function authenticatedDb(uid: string, phoneNumber: string) {
  return environment.authenticatedContext(uid, { phone_number: phoneNumber }).firestore()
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

  it('keeps every other collection denied', async () => {
    const database = authenticatedDb(OWNER_UID, OWNER_PHONE)
    await assertFails(setDoc(doc(database, 'editions', 'edition-a'), { name: 'Not allowed' }))
  })
})
