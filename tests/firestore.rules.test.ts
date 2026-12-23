import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { collection, collectionGroup, deleteDoc, doc, getDoc, getDocs, limit, query, serverTimestamp, setDoc, Timestamp, updateDoc, where } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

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

async function seedActiveUser(uid: string, phoneNumber: string) {
  await environment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'users', uid), userDocument(uid, {
      mobileE164: phoneNumber,
      fullName: 'Active Participant',
      profileCompleted: true,
    }))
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

function eventDocument(editionId: string, eventId: string, overrides: Record<string, unknown> = {}) {
  const timestamp = Timestamp.fromMillis(1_700_000_000_000)
  return {
    id: eventId,
    editionId,
    name: 'Classical Group Dance',
    code: 'classical-group-dance',
    category: 'Dance',
    type: 'GROUP',
    mode: 'LIVE',
    description: 'A live cultural performance.',
    rules: 'Follow the published time limit.',
    eligibility: 'Open to edition participants.',
    minParticipants: 4,
    maxParticipants: 12,
    maxEntriesPerParticipant: 1,
    maxEntriesPerCompany: 2,
    capacity: 30,
    feeAmountPaise: 150000,
    currency: 'INR',
    registrationOpenAt: timestamp,
    registrationCloseAt: Timestamp.fromMillis(1_700_100_000_000),
    startsAt: Timestamp.fromMillis(1_700_200_000_000),
    endsAt: Timestamp.fromMillis(1_700_210_000_000),
    venue: 'Main stage',
    judgingCriteria: ['Technique'],
    prizes: [{ position: 1, label: 'First', points: 10 }],
    status: 'PUBLISHED',
    publishedAt: timestamp,
    createdAt: timestamp,
    updatedAt: timestamp,
    ...overrides,
  }
}

async function seedEventData() {
  await environment.withSecurityRulesDisabled(async (context) => {
    const database = context.firestore()
    await setDoc(doc(database, 'editions', 'public-edition', 'events', 'published-event'), eventDocument('public-edition', 'published-event'))
    await setDoc(doc(database, 'editions', 'public-edition', 'events', 'draft-event'), eventDocument('public-edition', 'draft-event', { code: 'draft-event', status: 'DRAFT', publishedAt: null }))
    await setDoc(doc(database, 'editions', 'private-edition', 'events', 'private-event'), eventDocument('private-edition', 'private-event'))
    await setDoc(doc(database, 'editions', 'public-edition', 'eventCodeReservations', 'classical-group-dance'), { editionId: 'public-edition', eventId: 'published-event', code: 'classical-group-dance', createdAt: Timestamp.fromMillis(1_700_000_000_000) })
  })
}

async function seedFoundationData() {
  await environment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'editions', 'public-edition'), editionDocument('public-edition', { isPublic: true }))
    await setDoc(doc(context.firestore(), 'editions', 'private-edition'), editionDocument('private-edition'))
    await setDoc(doc(context.firestore(), 'companies', 'active-company'), companyDocument('active-company'))
    await setDoc(doc(context.firestore(), 'companies', 'inactive-company'), companyDocument('inactive-company', { name: 'Legacy Company', normalizedName: 'legacy company', status: 'INACTIVE' }))
  })
}

function membershipDocument(editionId: string, userId: string, overrides: Record<string, unknown> = {}) {
  const createdAt = Timestamp.fromMillis(1_700_000_000_000)
  return {
    editionId,
    userId,
    tarangId: 'TRG26-00001',
    companyId: 'active-company',
    companyNameSnapshot: 'UST Global',
    createdAt,
    updatedAt: createdAt,
    ...overrides,
  }
}

function companyRequestDocument(editionId: string, userId: string, overrides: Record<string, unknown> = {}) {
  const createdAt = Timestamp.fromMillis(1_700_000_000_000)
  return {
    editionId,
    userId,
    requestedName: 'Acme Technologies',
    normalizedRequestedName: 'acme technologies',
    status: 'PENDING',
    resolvedCompanyId: null,
    createdAt,
    updatedAt: createdAt,
    resolvedAt: null,
    resolvedByUid: null,
    ...overrides,
  }
}

async function seedPhase1CData() {
  await environment.withSecurityRulesDisabled(async (context) => {
    const database = context.firestore()
    await setDoc(doc(database, 'editions', 'edition-a'), editionDocument('edition-a', { isPublic: true }))
    await setDoc(doc(database, 'editions', 'edition-a', 'memberships', OWNER_UID), membershipDocument('edition-a', OWNER_UID))
    await setDoc(doc(database, 'editions', 'edition-a', 'memberships', OTHER_UID), membershipDocument('edition-a', OTHER_UID, { tarangId: 'TRG26-00002' }))
    await setDoc(doc(database, 'editions', 'edition-a', 'companyRequests', 'request-owner'), companyRequestDocument('edition-a', OWNER_UID))
    await setDoc(doc(database, 'editions', 'edition-a', 'companyRequests', 'request-other'), companyRequestDocument('edition-a', OTHER_UID, { requestedName: 'Other Company', normalizedRequestedName: 'other company' }))
    await setDoc(doc(database, 'editions', 'edition-a', 'settings', 'participantIdentity'), {
      editionId: 'edition-a',
      prefix: 'TRG26',
      sequencePadding: 5,
      startingSequence: 1,
      createdAt: Timestamp.fromMillis(1_700_000_000_000),
      updatedAt: Timestamp.fromMillis(1_700_000_000_000),
    })
    await setDoc(doc(database, 'editions', 'edition-a', 'internal', 'tarangIdAllocator'), {
      editionId: 'edition-a',
      nextSequence: 1,
      updatedAt: Timestamp.fromMillis(1_700_000_000_000),
    })
    await setDoc(doc(database, 'editions', 'edition-a', 'companyRequestReservations', OWNER_UID), {
      editionId: 'edition-a',
      userId: OWNER_UID,
      requestId: 'request-owner',
      createdAt: Timestamp.fromMillis(1_700_000_000_000),
    })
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
    await assertSucceeds(updateDoc(doc(authenticatedDb(OWNER_UID, OWNER_PHONE), 'users', OWNER_UID), { fullName: 'Ajith Divakaran', email: 'ajith@example.com', gender: 'MALE', profileCompleted: true, updatedAt: serverTimestamp() }))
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

describe('edition event security rules', () => {
  it('allows anonymous published browsing of registration-open test editions only, without exposing private records', async () => {
    await environment.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore()
      await setDoc(doc(db, 'editions', 'test-open'), editionDocument('test-open', { isTest: true, status: 'REGISTRATION_OPEN' }))
      await setDoc(doc(db, 'editions', 'test-draft'), editionDocument('test-draft', { isTest: true }))
      await setDoc(doc(db, 'editions', 'test-open', 'events', 'published'), eventDocument('test-open', 'published', { status: 'PUBLISHED' }))
      await setDoc(doc(db, 'editions', 'test-open', 'events', 'draft'), eventDocument('test-open', 'draft', { status: 'DRAFT' }))
      await setDoc(doc(db, 'editions', 'test-draft', 'events', 'published'), eventDocument('test-draft', 'published', { status: 'PUBLISHED' }))
      await setDoc(doc(db, 'editions', 'test-open', 'testAccess', OWNER_UID), { active: true })
      await setDoc(doc(db, 'editions', 'test-open', 'memberships', OWNER_UID), membershipDocument('test-open', OWNER_UID))
      await setDoc(doc(db, 'editions', 'test-open', 'eventRegistrations', 'registration'), { id: 'registration', editionId: 'test-open', participantIds: [OWNER_UID] })
    })
    const db = environment.unauthenticatedContext().firestore()
    const editions = await assertSucceeds(getDocs(query(collection(db, 'editions'), where('isTest', '==', true), where('status', '==', 'REGISTRATION_OPEN'))))
    expect(editions.docs.map(item => item.id)).toEqual(['test-open'])
    await assertFails(getDocs(query(collection(db, 'editions'), where('isTest', '==', true))))
    await assertSucceeds(getDoc(doc(db, 'editions', 'test-open')))
    await assertFails(getDoc(doc(db, 'editions', 'test-draft')))
    await assertSucceeds(getDoc(doc(db, 'editions', 'test-open', 'events', 'published')))
    await assertFails(getDoc(doc(db, 'editions', 'test-open', 'events', 'draft')))
    await assertFails(getDoc(doc(db, 'editions', 'test-draft', 'events', 'published')))
    const events = await assertSucceeds(getDocs(query(collection(db, 'editions', 'test-open', 'events'), where('editionId', '==', 'test-open'), where('status', '==', 'PUBLISHED'))))
    expect(events.docs.map(item => item.id)).toEqual(['published'])
    await assertFails(getDoc(doc(db, 'editions', 'test-open', 'testAccess', OWNER_UID)))
    await assertFails(getDoc(doc(db, 'editions', 'test-open', 'memberships', OWNER_UID)))
    await assertFails(getDoc(doc(db, 'editions', 'test-open', 'eventRegistrations', 'registration')))
    await assertFails(setDoc(doc(db, 'editions', 'test-open', 'eventRegistrations', 'new'), { editionId: 'test-open' }))
    await seedActiveUser(OWNER_UID, OWNER_PHONE)
    const owner = authenticatedDb(OWNER_UID, OWNER_PHONE)
    const otherPhone = '+919876543211'
    await seedActiveUser(OTHER_UID, otherPhone)
    const ungranted = authenticatedDb(OTHER_UID, otherPhone)
    await assertSucceeds(getDoc(doc(ungranted, 'editions', 'test-open', 'events', 'published')))
    await assertFails(getDoc(doc(ungranted, 'editions', 'test-open', 'memberships', OTHER_UID)))
    await assertFails(getDoc(doc(ungranted, 'editions', 'test-open', 'memberships', OWNER_UID)))
    await assertFails(getDoc(doc(ungranted, 'editions', 'test-open', 'eventRegistrations', 'registration')))
    await assertSucceeds(getDoc(doc(owner, 'editions', 'test-open', 'memberships', OWNER_UID)))
    await assertSucceeds(getDoc(doc(owner, 'editions', 'test-open', 'eventRegistrations', 'registration')))
    await environment.withSecurityRulesDisabled(async context => {
      await updateDoc(doc(context.firestore(), 'editions', 'test-open', 'testAccess', OWNER_UID), { active: false })
    })
    await assertFails(getDoc(doc(owner, 'editions', 'test-open', 'memberships', OWNER_UID)))
    await assertFails(getDoc(doc(owner, 'editions', 'test-open', 'eventRegistrations', 'registration')))
    await assertSucceeds(getDoc(doc(owner, 'editions', 'test-open', 'events', 'published')))

  })

  it('allows only published events under public editions to public clients', async () => {
    await seedFoundationData()
    await seedEventData()
    const database = environment.unauthenticatedContext().firestore()
    await assertSucceeds(getDoc(doc(database, 'editions', 'public-edition', 'events', 'published-event')))
    await assertFails(getDoc(doc(database, 'editions', 'public-edition', 'events', 'draft-event')))
    await assertFails(getDoc(doc(database, 'editions', 'private-edition', 'events', 'private-event')))
    const publicProgramme = await assertSucceeds(getDocs(query(collection(database, 'editions', 'public-edition', 'events'), where('editionId', '==', 'public-edition'), where('status', '==', 'PUBLISHED'))))
    expect(publicProgramme.docs.map(item => item.id)).toEqual(['published-event'])
    await assertFails(getDocs(query(collection(database, 'editions', 'private-edition', 'events'), where('editionId', '==', 'private-edition'), where('status', '==', 'PUBLISHED'))))
    await assertFails(getDocs(query(collection(database, 'editions', 'public-edition', 'events'), where('status', '==', 'PUBLISHED'))))
    await assertFails(getDocs(collection(database, 'editions', 'public-edition', 'events')))
  })

  it('denies direct publication even to client admins during open registration', async () => {
    await environment.withSecurityRulesDisabled(async context => {
      const db = context.firestore()
      await setDoc(doc(db, 'editions', 'open-edition'), editionDocument('open-edition', { isPublic: true, status: 'REGISTRATION_OPEN' }))
      await setDoc(doc(db, 'editions', 'open-edition', 'events', 'draft-event'), eventDocument('open-edition', 'draft-event', { status: 'DRAFT', publishedAt: null }))
    })
    await assertFails(updateDoc(doc(adminDb(), 'editions', 'open-edition', 'events', 'draft-event'), { status: 'PUBLISHED', publishedAt: serverTimestamp(), updatedAt: serverTimestamp() }))
    const guest = environment.unauthenticatedContext().firestore()
    await assertFails(getDoc(doc(guest, 'editions', 'open-edition', 'events', 'draft-event')))
  })

  it('allows admins to read event configuration but denies all direct writes', async () => {
    await seedFoundationData()
    await seedEventData()
    const database = adminDb()
    const eventRef = doc(database, 'editions', 'public-edition', 'events', 'published-event')
    await assertSucceeds(getDoc(eventRef))
    await assertSucceeds(getDocs(collection(database, 'editions', 'public-edition', 'events')))
    await assertFails(updateDoc(eventRef, { name: 'Changed' }))
    await assertFails(setDoc(doc(database, 'editions', 'public-edition', 'events', 'new-event'), eventDocument('public-edition', 'new-event')))
    await assertFails(deleteDoc(eventRef))
  })

  it('keeps event code reservations backend-only', async () => {
    await seedFoundationData()
    await seedEventData()
    const reference = doc(adminDb(), 'editions', 'public-edition', 'eventCodeReservations', 'classical-group-dance')
    await assertFails(getDoc(reference))
    await assertFails(updateDoc(reference, { eventId: 'other-event' }))
  })
})

describe('edition memberships security rules', () => {
  it('allows an eligible owner to observe that their exact membership does not exist', async () => {
    await seedActiveUser(OWNER_UID, OWNER_PHONE)
    await environment.withSecurityRulesDisabled(async context => setDoc(doc(context.firestore(), 'editions', 'edition-without-membership'), editionDocument('edition-without-membership', { isPublic: true })))
    const snapshot = await assertSucceeds(getDoc(doc(authenticatedDb(OWNER_UID, OWNER_PHONE), 'editions', 'edition-without-membership', 'memberships', OWNER_UID)))
    expect(snapshot.exists()).toBe(false)
  })

  it('allows an active, profile-complete owner to read their valid membership', async () => {
    await seedActiveUser(OWNER_UID, OWNER_PHONE)
    await seedPhase1CData()
    await assertSucceeds(getDoc(doc(authenticatedDb(OWNER_UID, OWNER_PHONE), 'editions', 'edition-a', 'memberships', OWNER_UID)))
  })

  it('denies another participant and an unauthenticated user', async () => {
    await seedActiveUser(OWNER_UID, OWNER_PHONE)
    await seedActiveUser(OTHER_UID, '+919123456789')
    await seedPhase1CData()
    const reference = ['editions', 'edition-a', 'memberships', OWNER_UID] as const
    await assertFails(getDoc(doc(authenticatedDb(OTHER_UID, '+919123456789'), ...reference)))
    await assertFails(getDoc(doc(environment.unauthenticatedContext().firestore(), ...reference)))
  })

  it('denies an owner whose global account is not active and complete', async () => {
    await seedOwner()
    await seedPhase1CData()
    await assertFails(getDoc(doc(authenticatedDb(OWNER_UID, OWNER_PHONE), 'editions', 'edition-a', 'memberships', OWNER_UID)))
  })

  it('denies participants from listing all edition memberships', async () => {
    await seedActiveUser(OWNER_UID, OWNER_PHONE)
    await seedPhase1CData()
    await assertFails(getDocs(collection(authenticatedDb(OWNER_UID, OWNER_PHONE), 'editions', 'edition-a', 'memberships')))
  })

  it('denies a query for another participant membership', async () => {
    await seedActiveUser(OWNER_UID, OWNER_PHONE)
    await seedPhase1CData()
    const database = authenticatedDb(OWNER_UID, OWNER_PHONE)
    await assertFails(getDocs(query(
      collection(database, 'editions', 'edition-a', 'memberships'),
      where('userId', '==', OTHER_UID),
    )))
  })

  it('denies cross-user and cross-edition-wide collection-group membership queries', async () => {
    await seedActiveUser(OWNER_UID, OWNER_PHONE)
    await seedPhase1CData()
    const database = authenticatedDb(OWNER_UID, OWNER_PHONE)
    await assertFails(getDocs(query(collectionGroup(database, 'memberships'), where('userId', '==', OTHER_UID))))
    await assertFails(getDocs(query(collectionGroup(database, 'memberships'), where('userId', '==', OWNER_UID))))
  })

  it('allows an admin to read a valid membership', async () => {
    await seedPhase1CData()
    await assertSucceeds(getDoc(doc(adminDb(), 'editions', 'edition-a', 'memberships', OWNER_UID)))
  })

  it('denies participant membership create, update and delete', async () => {
    await seedActiveUser(OWNER_UID, OWNER_PHONE)
    await seedPhase1CData()
    const database = authenticatedDb(OWNER_UID, OWNER_PHONE)
    await assertFails(setDoc(doc(database, 'editions', 'edition-b', 'memberships', OWNER_UID), membershipDocument('edition-b', OWNER_UID, { createdAt: serverTimestamp(), updatedAt: serverTimestamp() })))
    await assertFails(updateDoc(doc(database, 'editions', 'edition-a', 'memberships', OWNER_UID), { companyId: 'other-company', updatedAt: serverTimestamp() }))
    await assertFails(deleteDoc(doc(database, 'editions', 'edition-a', 'memberships', OWNER_UID)))
  })

  it('denies admin-client membership create, update and delete', async () => {
    await seedPhase1CData()
    const database = adminDb()
    await assertFails(setDoc(doc(database, 'editions', 'edition-b', 'memberships', OWNER_UID), membershipDocument('edition-b', OWNER_UID, { createdAt: serverTimestamp(), updatedAt: serverTimestamp() })))
    await assertFails(updateDoc(doc(database, 'editions', 'edition-a', 'memberships', OWNER_UID), { tarangId: 'TRG26-99999', updatedAt: serverTimestamp() }))
    await assertFails(deleteDoc(doc(database, 'editions', 'edition-a', 'memberships', OWNER_UID)))
  })

  it('does not expose a membership with a mismatched stored edition ID', async () => {
    await seedActiveUser(OWNER_UID, OWNER_PHONE)
    await environment.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'editions', 'edition-a', 'memberships', OWNER_UID), membershipDocument('edition-b', OWNER_UID))
    })
    await assertFails(getDoc(doc(authenticatedDb(OWNER_UID, OWNER_PHONE), 'editions', 'edition-a', 'memberships', OWNER_UID)))
    await assertFails(getDoc(doc(adminDb(), 'editions', 'edition-a', 'memberships', OWNER_UID)))
  })

  it('does not expose a membership with a mismatched stored user ID', async () => {
    await seedActiveUser(OWNER_UID, OWNER_PHONE)
    await environment.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'editions', 'edition-a', 'memberships', OWNER_UID), membershipDocument('edition-a', OTHER_UID))
    })
    await assertFails(getDoc(doc(authenticatedDb(OWNER_UID, OWNER_PHONE), 'editions', 'edition-a', 'memberships', OWNER_UID)))
    await assertFails(getDoc(doc(adminDb(), 'editions', 'edition-a', 'memberships', OWNER_UID)))
  })
})

describe('edition company requests security rules', () => {
  it('allows an active owner to read and query their own historical requests', async () => {
    await seedActiveUser(OWNER_UID, OWNER_PHONE)
    await seedPhase1CData()
    const database = authenticatedDb(OWNER_UID, OWNER_PHONE)
    await assertSucceeds(getDoc(doc(database, 'editions', 'edition-a', 'companyRequests', 'request-owner')))
    await assertSucceeds(getDocs(query(
      collection(database, 'editions', 'edition-a', 'companyRequests'),
      where('editionId', '==', 'edition-a'),
      where('userId', '==', OWNER_UID),
    )))
  })

  it('allows the participant workflow to query only its own pending request', async () => {
    await seedActiveUser(OWNER_UID, OWNER_PHONE)
    await seedPhase1CData()
    const database = authenticatedDb(OWNER_UID, OWNER_PHONE)
    const snapshot = await assertSucceeds(getDocs(query(
      collection(database, 'editions', 'edition-a', 'companyRequests'),
      where('editionId', '==', 'edition-a'),
      where('userId', '==', OWNER_UID),
      where('status', '==', 'PENDING'),
      limit(2),
    )))
    expect(snapshot.docs.map((item) => item.id)).toEqual(['request-owner'])
  })

  it('denies another participant, unauthenticated access and broad participant lists', async () => {
    await seedActiveUser(OWNER_UID, OWNER_PHONE)
    await seedActiveUser(OTHER_UID, '+919123456789')
    await seedPhase1CData()
    const path = ['editions', 'edition-a', 'companyRequests', 'request-owner'] as const
    await assertFails(getDoc(doc(authenticatedDb(OTHER_UID, '+919123456789'), ...path)))
    await assertFails(getDoc(doc(environment.unauthenticatedContext().firestore(), ...path)))
    await assertFails(getDocs(collection(authenticatedDb(OWNER_UID, OWNER_PHONE), 'editions', 'edition-a', 'companyRequests')))
  })

  it('denies cross-user and cross-edition-wide collection-group request queries', async () => {
    await seedActiveUser(OWNER_UID, OWNER_PHONE)
    await seedPhase1CData()
    const database = authenticatedDb(OWNER_UID, OWNER_PHONE)
    await assertFails(getDocs(query(collectionGroup(database, 'companyRequests'), where('userId', '==', OTHER_UID))))
    await assertFails(getDocs(query(collectionGroup(database, 'companyRequests'), where('userId', '==', OWNER_UID))))
  })

  it('allows an admin to read a valid request', async () => {
    await seedPhase1CData()
    await assertSucceeds(getDoc(doc(adminDb(), 'editions', 'edition-a', 'companyRequests', 'request-owner')))
  })

  it('does not expose a request with a mismatched stored edition ID', async () => {
    await seedActiveUser(OWNER_UID, OWNER_PHONE)
    await environment.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'editions', 'edition-a', 'companyRequests', 'mismatched'), companyRequestDocument('edition-b', OWNER_UID))
    })
    await assertFails(getDoc(doc(authenticatedDb(OWNER_UID, OWNER_PHONE), 'editions', 'edition-a', 'companyRequests', 'mismatched')))
    await assertFails(getDoc(doc(adminDb(), 'editions', 'edition-a', 'companyRequests', 'mismatched')))
  })

  it('denies participant direct create, update and delete', async () => {
    await seedActiveUser(OWNER_UID, OWNER_PHONE)
    await seedPhase1CData()
    const database = authenticatedDb(OWNER_UID, OWNER_PHONE)
    await assertFails(setDoc(doc(database, 'editions', 'edition-a', 'companyRequests', 'new-request'), companyRequestDocument('edition-a', OWNER_UID, { createdAt: serverTimestamp(), updatedAt: serverTimestamp() })))
    await assertFails(updateDoc(doc(database, 'editions', 'edition-a', 'companyRequests', 'request-owner'), { status: 'WITHDRAWN', updatedAt: serverTimestamp() }))
    await assertFails(deleteDoc(doc(database, 'editions', 'edition-a', 'companyRequests', 'request-owner')))
  })

  it('denies admin-client create, resolution and delete', async () => {
    await seedPhase1CData()
    const database = adminDb()
    await assertFails(setDoc(doc(database, 'editions', 'edition-a', 'companyRequests', 'new-request'), companyRequestDocument('edition-a', OWNER_UID, { createdAt: serverTimestamp(), updatedAt: serverTimestamp() })))
    await assertFails(updateDoc(doc(database, 'editions', 'edition-a', 'companyRequests', 'request-owner'), { status: 'APPROVED', resolvedCompanyId: 'active-company', resolvedAt: serverTimestamp(), resolvedByUid: 'admin-user', updatedAt: serverTimestamp() }))
    await assertFails(deleteDoc(doc(database, 'editions', 'edition-a', 'companyRequests', 'request-owner')))
  })
})

describe('participant identity infrastructure security rules', () => {
  it('keeps participant identity policy least-privilege and admin-read-only', async () => {
    await seedActiveUser(OWNER_UID, OWNER_PHONE)
    await seedPhase1CData()
    const path = ['editions', 'edition-a', 'settings', 'participantIdentity'] as const
    await assertFails(getDoc(doc(authenticatedDb(OWNER_UID, OWNER_PHONE), ...path)))
    await assertFails(getDoc(doc(environment.unauthenticatedContext().firestore(), ...path)))
    await assertSucceeds(getDoc(doc(adminDb(), ...path)))
    await assertFails(updateDoc(doc(authenticatedDb(OWNER_UID, OWNER_PHONE), ...path), { prefix: 'CHANGED', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(doc(adminDb(), ...path), { prefix: 'CHANGED', updatedAt: serverTimestamp() }))
    await assertFails(deleteDoc(doc(adminDb(), ...path)))
    await assertFails(setDoc(doc(adminDb(), 'editions', 'edition-b', 'settings', 'participantIdentity'), {
      editionId: 'edition-b',
      prefix: 'TRG27',
      sequencePadding: 5,
      startingSequence: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }))
  })

  it('denies allocator reads and writes to participants, admins and unauthenticated users', async () => {
    await seedPhase1CData()
    const path = ['editions', 'edition-a', 'internal', 'tarangIdAllocator'] as const
    const participant = authenticatedDb(OWNER_UID, OWNER_PHONE)
    await assertFails(getDoc(doc(participant, ...path)))
    await assertFails(getDoc(doc(adminDb(), ...path)))
    await assertFails(getDoc(doc(environment.unauthenticatedContext().firestore(), ...path)))
    await assertFails(updateDoc(doc(participant, ...path), { nextSequence: 2, updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(doc(adminDb(), ...path), { nextSequence: 2, updatedAt: serverTimestamp() }))
  })

  it('keeps pending-request reservations backend-only', async () => {
    await seedPhase1CData()
    const path = ['editions', 'edition-a', 'companyRequestReservations', OWNER_UID] as const
    await assertFails(getDoc(doc(authenticatedDb(OWNER_UID, OWNER_PHONE), ...path)))
    await assertFails(getDoc(doc(adminDb(), ...path)))
    await assertFails(deleteDoc(doc(adminDb(), ...path)))
  })
})

describe('event registration security rules', () => {
  const registrationPath = ['editions', 'edition-a', 'eventRegistrations', 'registration-a'] as const
  const registration = {
    id: 'registration-a', editionId: 'edition-a', eventId: 'event-a', eventCodeSnapshot: 'solo-song', eventNameSnapshot: 'Solo Song',
    type: 'INDIVIDUAL', participantIds: [OWNER_UID], participantTarangIds: ['TRG26-00001'], confirmedParticipantIds: [OWNER_UID], pendingParticipantIds: [],
    initiatorUserId: OWNER_UID, companyId: 'active-company', companyNameSnapshot: 'UST Global', origin: 'PARTICIPANT', paymentResponsibility: { type: 'PARTICIPANT', userId: OWNER_UID, companyId: null, batchId: null }, paymentOrderId: null,
    amountPaise: 0, currency: 'INR', status: 'CONFIRMED', paymentStatus: 'NOT_REQUIRED', idempotencyKey: 'request-1234567890',
    expiresAt: null, cancelledAt: null, cancelledByUid: null, createdAt: Timestamp.fromMillis(1_700_000_000_000), updatedAt: Timestamp.fromMillis(1_700_000_000_000),
  }

  beforeEach(async () => {
    await seedActiveUser(OWNER_UID, OWNER_PHONE)
    await seedActiveUser(OTHER_UID, '+919123456789')
    await environment.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'editions', 'edition-a'), editionDocument('edition-a', { isPublic: true }))
      await setDoc(doc(context.firestore(), ...registrationPath), registration)
    })
  })

  it('allows an active participant to read only a registration containing their UID', async () => {
    await assertSucceeds(getDoc(doc(authenticatedDb(OWNER_UID, OWNER_PHONE), ...registrationPath)))
    await assertFails(getDoc(doc(authenticatedDb(OTHER_UID, '+919123456789'), ...registrationPath)))
    await assertFails(getDoc(doc(environment.unauthenticatedContext().firestore(), ...registrationPath)))
  })

  it('denies participant collection queries even when constrained to the owner', async () => {
    const owner = authenticatedDb(OWNER_UID, OWNER_PHONE)
    await assertFails(getDocs(query(collection(owner, 'editions', 'edition-a', 'eventRegistrations'), where('participantIds', 'array-contains', OWNER_UID))))
    await assertFails(getDocs(collection(owner, 'editions', 'edition-a', 'eventRegistrations')))
    await assertFails(getDocs(query(collection(owner, 'editions', 'edition-a', 'eventRegistrations'), where('participantIds', 'array-contains', OTHER_UID))))
  })

  it('fails closed for malformed edition and document identity', async () => {
    await environment.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'editions', 'edition-a', 'eventRegistrations', 'bad-id'), { ...registration, id: 'different' })
      await setDoc(doc(context.firestore(), 'editions', 'edition-a', 'eventRegistrations', 'bad-edition'), { ...registration, id: 'bad-edition', editionId: 'edition-b' })
    })
    const owner = authenticatedDb(OWNER_UID, OWNER_PHONE)
    await assertFails(getDoc(doc(owner, 'editions', 'edition-a', 'eventRegistrations', 'bad-id')))
    await assertFails(getDoc(doc(owner, 'editions', 'edition-a', 'eventRegistrations', 'bad-edition')))
    await assertFails(getDoc(doc(adminDb(), 'editions', 'edition-a', 'eventRegistrations', 'bad-id')))
  })

  it('denies all direct registration writes including admin clients', async () => {
    await assertFails(setDoc(doc(authenticatedDb(OWNER_UID, OWNER_PHONE), 'editions', 'edition-a', 'eventRegistrations', 'new'), { ...registration, id: 'new' }))
    await assertFails(updateDoc(doc(adminDb(), ...registrationPath), { status: 'CANCELLED' }))
    await assertFails(deleteDoc(doc(adminDb(), ...registrationPath)))
  })

  it('keeps counters and idempotency state backend-only', async () => {
    for (const path of [
      ['eventRegistrationCounters', 'event-a'], ['eventParticipantRegistrationCounters', 'participant-key'],
      ['eventCompanyRegistrationCounters', 'company-key'], ['eventRegistrationIdempotency', 'request-key'],
    ]) {
      await assertFails(getDoc(doc(authenticatedDb(OWNER_UID, OWNER_PHONE), 'editions', 'edition-a', path[0], path[1])))
      await assertFails(getDoc(doc(adminDb(), 'editions', 'edition-a', path[0], path[1])))
    }
  })
})

describe('companies security rules', () => {
  it('allows authenticated active-company reads but hides inactive companies', async () => {
    await seedFoundationData()
    const database = authenticatedDb(OWNER_UID, OWNER_PHONE)
    await assertSucceeds(getDoc(doc(database, 'companies', 'active-company')))
    await assertFails(getDoc(doc(database, 'companies', 'inactive-company')))
    const snapshot = await assertSucceeds(getDocs(query(collection(database, 'companies'), where('status', '==', 'ACTIVE'))))
    expect(snapshot.docs.map((item) => item.id)).toEqual(['active-company'])
  })

  it('does not expose Company Master to unauthenticated users', async () => {
    await seedFoundationData()
    await assertFails(getDoc(doc(environment.unauthenticatedContext().firestore(), 'companies', 'active-company')))
  })

  it('allows admins to read inactive companies', async () => {
    await seedFoundationData()
    await assertSucceeds(getDoc(doc(adminDb(), 'companies', 'inactive-company')))
  })

  it('denies direct company writes to participants and admin clients', async () => {
    const participantDatabase = authenticatedDb(OWNER_UID, OWNER_PHONE)
    await assertFails(setDoc(doc(participantDatabase, 'companies', 'company-a'), companyDocument('company-a', { createdAt: serverTimestamp(), updatedAt: serverTimestamp() })))
    await assertFails(setDoc(doc(adminDb(), 'companies', 'company-a'), companyDocument('company-a', { createdAt: serverTimestamp(), updatedAt: serverTimestamp() })))
    await seedFoundationData()
    await assertFails(updateDoc(doc(adminDb(), 'companies', 'active-company'), { status: 'INACTIVE', updatedAt: serverTimestamp() }))
  })

  it('denies company deletion even to admins', async () => {
    await seedFoundationData()
    await assertFails(deleteDoc(doc(adminDb(), 'companies', 'active-company')))
  })

  it('keeps normalized company-name reservations backend-only', async () => {
    const reference = doc(adminDb(), 'companyNameReservations', 'hashed-name')
    await assertFails(getDoc(reference))
    await assertFails(setDoc(reference, { companyId: 'company-a' }))
    await assertFails(deleteDoc(reference))
  })
})

describe('company portal security rules', () => {
  const protectedPaths = [
    ['editions', 'edition-a', 'companyAccounts', 'company-a'],
    ['editions', 'edition-a', 'companyAccounts', 'company-a', 'roleAssignments', OWNER_UID],
    ['editions', 'edition-a', 'companyAccounts', 'company-a', 'associates', OWNER_UID],
    ['editions', 'edition-a', 'companyAccounts', 'company-a', 'employeeRoster', 'employee-a'],
    ['editions', 'edition-a', 'companyAccounts', 'company-a', 'employeeMobileReservations', 'mobile-a'],
    ['editions', 'edition-a', 'companyAccounts', 'company-a', 'employeeUserReservations', 'user-a'],
    ['hrMobileClaims', 'claim-a', 'editions', 'edition-a'],
    ['editions', 'edition-a', 'hrParticipantIdentities', 'hr:participant-a'],
    ['editions', 'edition-a', 'companyAccounts', 'company-a', 'invitations', 'invite-a'],
    ['editions', 'edition-a', 'companyBatches', 'batch-a'],
    ['editions', 'edition-a', 'eventRegistrationConsents', 'consent-a'],
    ['editions', 'edition-a', 'paymentOrders', 'order-a'],
    ['companyInvitationTokens', 'token-digest'],
  ]

  it('denies participant and admin client access to backend-owned portal state', async () => {
    for (const path of protectedPaths) {
      await assertFails(getDoc(doc(authenticatedDb(OWNER_UID, OWNER_PHONE), ...path)))
      await assertFails(getDoc(doc(adminDb(), ...path)))
      await assertFails(setDoc(doc(adminDb(), ...path), { unsafe: true }))
    }
  })

  it('denies payment order creation, settlement and listing from participant clients', async () => {
    const database = authenticatedDb(OWNER_UID, OWNER_PHONE)
    const ref = doc(database, 'editions', 'edition-a', 'paymentOrders', 'a'.repeat(64))
    await assertFails(setDoc(ref, { status: 'PAID', amountPaise: 100, provider: 'COFEE_SANDBOX' }))
    await assertFails(getDocs(collection(database, 'editions', 'edition-a', 'paymentOrders')))
    await assertFails(getDocs(collection(adminDb(), 'editions', 'edition-a', 'paymentOrders')))
  })

  it('denies unauthenticated portal access and protected collection listing', async () => {
    const database = environment.unauthenticatedContext().firestore()
    await assertFails(getDoc(doc(database, ...protectedPaths[0])))
    await assertFails(getDocs(collection(database, 'editions', 'edition-a', 'companyBatches')))
    await assertFails(getDocs(collection(database, 'editions', 'edition-a', 'eventRegistrationConsents')))
    await assertFails(getDocs(collectionGroup(database, 'roleAssignments')))
    await assertFails(getDocs(collectionGroup(database, 'employeeRoster')))
    await assertFails(getDocs(collection(adminDb(), 'editions', 'edition-a', 'companyAccounts', 'company-a', 'employeeRoster')))
  })
})


describe('mandatory profile fields and notification privacy', () => {
  it('requires email and gender for profile completion, and prevents changing a recorded gender', async () => {
    await seedOwner()
    const ref=doc(authenticatedDb(OWNER_UID, OWNER_PHONE), 'users', OWNER_UID)
    const profile={fullName:'Participant',profileCompleted:true,updatedAt:serverTimestamp()}
    await assertFails(updateDoc(ref,{...profile,gender:'MALE'}))
    await assertFails(updateDoc(ref,{...profile,email:'person@example.com'}))
    await assertSucceeds(updateDoc(ref,{...profile,email:'person@example.com',gender:'MALE'}))
    await assertFails(updateDoc(ref,{gender:'FEMALE',updatedAt:serverTimestamp()}))
  })
  it('denies client access to email notification records', async () => {
    const ref=doc(adminDb(),'emailNotifications','sample')
    await assertFails(setDoc(ref,{status:'AWAITING_EMAIL_VERIFICATION'}))
    await assertFails(getDoc(ref))
  })
})
