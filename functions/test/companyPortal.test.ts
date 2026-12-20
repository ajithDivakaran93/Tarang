import { createManageTestAccessHandler } from '../src/testEditionAccess'
import { listCompanyAccountsForAdminHandler } from '../src/companyPortal'
import { submitHrRosterBatchHandler, claimMyHrRegistrationsHandler } from '../src/hrRosterRegistrations'
import { createExpireCompanyBatchesHandler } from '../src/companyBatchRegistrations'
import { participantCounterRef, eventCounterRef } from '../src/eventRegistrationState'
import { listMyEventRegistrationsHandler } from '../src/eventRegistrations'
import { importCompanyEmployeesHandler, listCompanyEmployeesHandler, linkCompanyEmployeeHandler } from '../src/companyEmployeeRoster'
import { createAdminRegistrationListHandler } from '../src/adminRegistrations'
import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getFirestore, Timestamp, type Firestore } from 'firebase-admin/firestore'
import { listCompanyDirectoryHandler } from '../src/companyDirectory'
import { createIndividualEventRegistrationHandler } from '../src/eventRegistrations'
import type { CallableRequest } from 'firebase-functions/v2/https'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  acceptCompanyInvitationHandler,
  createCompanyBatchHandler,
  createCompanyInvitationHandler,
  previewCompanyBatchHandler,
  getCompanyPortalHandler,
  requestCompanyAccountHandler,
  revokeCompanyInvitationHandler,
  reviewCompanyAccountHandler,
  updateCompanyBatchHandler,
  verifyCompanyAssociateHandler,
} from '../src/companyPortal'

const PROJECT_ID = 'demo-tarang-phase1c2a'; const EDITION = 'edition-company'; const COMPANY = 'company-a'
let app: App; let database: Firestore
const call = (uid: string | null, data: unknown, admin = false) => ({ auth: uid ? { uid, token: admin ? { admin: true } : {} } : undefined, data }) as unknown as CallableRequest<unknown>
const now = () => Timestamp.now()
function user(uid: string) { const stamp = now(); return { uid, mobileE164: '+919876543210', mobileVerified: true, fullName: `User ${uid}`, email: 'participant@example.com', gender: 'MALE', status: 'ACTIVE', profileCompleted: true, createdAt: stamp, updatedAt: stamp } }
function edition(overrides: Record<string, unknown> = {}) { const stamp = now(); return { id: EDITION, name: 'Tarang', code: 'tarang', seasonLabel: null, status: 'REGISTRATION_OPEN', startDate: null, endDate: null, registrationOpenAt: null, registrationCloseAt: null, isPublic: true, isFeatured: false, branding: { title: null, subtitle: null, logoUrl: null }, featureFlags: { companyPortal: true, submissions: false, whatsapp: false, certificates: false, publicLeaderboard: false, qr: false }, createdAt: stamp, updatedAt: stamp, ...overrides } }
function company(overrides: Record<string, unknown> = {}) { const stamp = now(); return { id: COMPANY, name: 'Example Company', normalizedName: 'example company', shortName: null, status: 'ACTIVE', website: null, createdAt: stamp, updatedAt: stamp, ...overrides } }
function membership(uid: string, companyId = COMPANY) { const stamp = now(); return { editionId: EDITION, userId: uid, tarangId: `TRG-${uid.toUpperCase()}`, companyId, companyNameSnapshot: 'Example Company', createdAt: stamp, updatedAt: stamp } }
function event() { const stamp = now(); return { id: 'event-a', editionId: EDITION, name: 'Solo Song', code: 'solo-song', category: 'Arts', type: 'INDIVIDUAL', mode: 'LIVE', description: 'Published event.', rules: 'Rules.', eligibility: 'Edition participants.', minParticipants: 1, maxParticipants: 1, maxEntriesPerParticipant: 1, maxEntriesPerCompany: 10, capacity: 100, feeAmountPaise: 5000, currency: 'INR', registrationOpenAt: Timestamp.fromMillis(Date.now() - 60_000), registrationCloseAt: Timestamp.fromMillis(Date.now() + 60_000), startsAt: Timestamp.fromMillis(Date.now() + 120_000), endsAt: Timestamp.fromMillis(Date.now() + 180_000), venue: 'Stage', judgingCriteria: ['Skill'], prizes: [{ position: 1, label: 'First', points: 10 }], status: 'PUBLISHED', publishedAt: stamp, createdAt: stamp, updatedAt: stamp } }

async function seedUser(uid: string, companyId = COMPANY) { await database.doc(`users/${uid}`).set(user(uid)); await database.doc(`editions/${EDITION}/memberships/${uid}`).set(membership(uid, companyId)) }
async function seed() { await database.doc(`editions/${EDITION}`).set(edition()); await database.doc(`companies/${COMPANY}`).set(company()); await seedUser('owner'); await seedUser('associate'); await database.doc(`editions/${EDITION}/events/event-a`).set(event()) }

beforeAll(() => { process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080'; app = initializeApp({ projectId: PROJECT_ID }, `company-portal-${Date.now()}`); database = getFirestore(app) })
beforeEach(async () => { const response = await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`, { method: 'DELETE' }); if (!response.ok) throw new Error('Unable to clear emulator.'); await seed() })
afterAll(async () => deleteApp(app))

async function approve() {
  const requestAccount = requestCompanyAccountHandler(database); const review = reviewCompanyAccountHandler(database)
  await requestAccount(call('owner', { editionId: EDITION, companyId: COMPANY })); await review(call('admin', { editionId: EDITION, companyId: COMPANY, decision: 'APPROVE' }, true))
}

describe('Company Portal trusted workflows', () => {
  it('resolves exact verified mobile for private tester access without weakening admin checks', async () => {
    await database.doc(`editions/${EDITION}`).update({isTest:true,isPublic:false})
    await database.doc('users/owner').update({mobileE164:'+919876543211'})
    const manage = createManageTestAccessHandler(database)
    const request = {editionId:EDITION,mobile:'+919876543211',active:true}
    await expect(manage(call('owner',request))).rejects.toMatchObject({code:'permission-denied'})
    await expect(manage(call('admin',request,true))).resolves.toMatchObject({uid:'owner',active:true})
    expect((await database.doc(`editions/${EDITION}/testAccess/owner`).get()).data()?.active).toBe(true)
    await database.doc('users/associate').update({mobileE164:request.mobile})
    await expect(manage(call('admin',{...request,active:false},true))).rejects.toMatchObject({code:'failed-precondition'})
    expect((await database.doc(`editions/${EDITION}/testAccess/owner`).get()).data()?.active).toBe(true)
    await manage(call('admin',{editionId:EDITION,uid:'owner',active:false},true))
    expect((await database.doc(`editions/${EDITION}/testAccess/owner`).get()).data()?.active).toBe(false)
  })
  it('only exposes requester names in the admin account list', async () => {
    await requestCompanyAccountHandler(database)(call('owner',{editionId:EDITION,companyId:COMPANY}))
    const list = listCompanyAccountsForAdminHandler(database)
    await expect(list(call('owner',{editionId:EDITION}))).rejects.toMatchObject({code:'permission-denied'})
    expect((await list(call('admin',{editionId:EDITION},true))).accounts).toMatchObject([{requesterName:'User owner'}])
    expect((await getCompanyPortalHandler(database)(call('owner',{editionId:EDITION}))).accounts[0]).not.toHaveProperty('requesterName')
  })
  async function accountlessRegistration(){
    await approve()
    const input={editionId:EDITION,companyId:COMPANY}
    const stamp=now()
    await database.doc(`editions/${EDITION}/settings/participantIdentity`).set({editionId:EDITION,prefix:'TRG',sequencePadding:5,startingSequence:1,createdAt:stamp,updatedAt:stamp})
    await database.doc(`editions/${EDITION}/internal/tarangIdAllocator`).set({editionId:EDITION,nextSequence:3,updatedAt:stamp})
    await importCompanyEmployeesHandler(database)(call('owner',{...input,employees:[{name:'Future Employee',employeeNumber:'NEW-1',mobile:'8765432109'}]}))
    const row=(await listCompanyEmployeesHandler(database)(call('owner',{...input,cursor:null}))).employees[0]
    const payload={...input,items:[{eventId:'event-a',employeeIds:[row.id]}],idempotencyKey:'hr-roster-request-001',attested:true,expectedAmountPaise:5000}
    const submit=submitHrRosterBatchHandler(database)
    await expect(submit(call('associate',payload))).rejects.toMatchObject({code:'permission-denied'})
    const first=await submit(call('owner',payload))
    expect(await submit(call('owner',payload))).toEqual(first)
    expect(first).toMatchObject({status:'READY_FOR_PAYMENT',totalAmountPaise:5000})
    const records=database.collection(`editions/${EDITION}/eventRegistrations`)
    const docs=await records.get()
    expect(docs.size).toBe(1)
    const registration=docs.docs[0]
    expect(registration.data()).toMatchObject({origin:'COMPANY',status:'PENDING_PAYMENT',participantTarangIds:['TRG-00003']})
    const provisional=registration.data().participantIds[0] as string
    expect(provisional.startsWith('hr:')).toBe(true)
    expect((await database.collection(`editions/${EDITION}/memberships`).get()).size).toBe(2)
    expect((await database.collection('users').get()).size).toBe(2)
    expect((await database.collection(`editions/${EDITION}/eventRegistrationConsents`).get()).empty).toBe(true)
    await expect(submit(call('owner',{...payload,idempotencyKey:'hr-roster-request-002'}))).rejects.toMatchObject({code:'resource-exhausted'})
    return {input,row,first,registration,provisional}
  }
  function verifiedCall(uid:string,mobile:string){
    return {auth:{uid,token:{phone_number:mobile}},data:{}} as unknown as CallableRequest<unknown>
  }
  it('maps accountless company registrations to the verified mobile account without duplicating reservations',async()=>{
    const {input,registration,provisional}=await accountlessRegistration()
    await database.doc('users/admin').set(user('admin'))
    const adminList=await createAdminRegistrationListHandler(database)(call('admin',{editionId:EDITION,cursor:null},true))
    expect(adminList.rows).toEqual([expect.objectContaining({id:registration.id,participants:[{name:'Future Employee',tarangId:'TRG-00003'}]})])
    const directory=await listCompanyDirectoryHandler(database)(call('owner',{...input,kind:'registrations',cursor:null}))
    expect(directory.registrations[0]).toMatchObject({participantNames:['Future Employee']})
    await database.doc('users/new-user').set({...user('new-user'),mobileE164:'+918765432109'})
    const claim=claimMyHrRegistrationsHandler(database)
    await expect(claim(verifiedCall('new-user','+919876543210'))).rejects.toMatchObject({code:'permission-denied'})
    expect(await claim(verifiedCall('new-user','+918765432109'))).toEqual({claimed:1,needsReview:0})
    expect(await claim(verifiedCall('new-user','+918765432109'))).toEqual({claimed:0,needsReview:0})
    expect((await registration.ref.get()).data()).toMatchObject({participantIds:['new-user'],participantTarangIds:['TRG-00003']})
    expect((await database.doc(`editions/${EDITION}/memberships/new-user`).get()).data()).toMatchObject({companyId:COMPANY,tarangId:'TRG-00003'})
    expect((await listCompanyEmployeesHandler(database)(call('owner',{...input,cursor:null}))).employees[0]).toMatchObject({linkedUserId:'new-user',linkedTarangId:'TRG-00003'})
    expect((await participantCounterRef(database,EDITION,'event-a',provisional).get()).data()).toMatchObject({heldEntries:0})
    expect((await participantCounterRef(database,EDITION,'event-a','new-user').get()).data()).toMatchObject({heldEntries:1})
    expect((await eventCounterRef(database,EDITION,'event-a').get()).data()).toMatchObject({heldEntries:1})
    const own=await listMyEventRegistrationsHandler(database)(call('new-user',{editionId:EDITION}))
    expect(own.registrations).toEqual([expect.objectContaining({id:registration.id,origin:'COMPANY',paymentStatus:'PENDING'})])
  })
  it('releases an unclaimed expired HR batch and does not show it after verified claim',async()=>{
    const {input,first,provisional}=await accountlessRegistration()
    await database.doc(`editions/${EDITION}/companyBatches/${first.batchId}`).update({expiresAt:Timestamp.fromMillis(Date.now()-1000)})
    await createExpireCompanyBatchesHandler(database)()
    expect((await participantCounterRef(database,EDITION,'event-a',provisional).get()).data()).toMatchObject({heldEntries:0})
    expect((await listCompanyDirectoryHandler(database)(call('owner',{...input,kind:'registrations',cursor:null}))).registrations).toEqual([])
    await database.doc('users/new-user').set({...user('new-user'),mobileE164:'+918765432109'})
    expect(await claimMyHrRegistrationsHandler(database)(verifiedCall('new-user','+918765432109'))).toEqual({claimed:1,needsReview:0})
    expect((await listMyEventRegistrationsHandler(database)(call('new-user',{editionId:EDITION}))).registrations).toEqual([])
  })

  it('creates accountless roster rows atomically, rejects conflicts and allows exact retries', async()=>{
    await approve()
    const save=importCompanyEmployeesHandler(database),list=listCompanyEmployeesHandler(database)
    const input={editionId:EDITION,companyId:COMPANY}
    const row={name:'New Employee',employeeNumber:' e-001 ',mobile:'+91 87654 32109'}
    await expect(save(call('associate',{...input,employees:[row]}))).rejects.toMatchObject({code:'permission-denied'})
    const results=await Promise.all([save(call('owner',{...input,employees:[row]})),save(call('owner',{...input,employees:[row]}))])
    expect(results.reduce((sum,result)=>sum+result.created,0)).toBe(1)
    expect(results.reduce((sum,result)=>sum+result.unchanged,0)).toBe(1)
    await expect(save(call('owner',{...input,employees:[{name:'Other',employeeNumber:'e-002',mobile:'7654321098'},{name:'Conflict',employeeNumber:'e-003',mobile:'8765432109'}]}))).rejects.toMatchObject({code:'already-exists'})
    await expect(save(call('owner',{...input,employees:[{...row,employeeNumber:'E-001',mobile:'9876543210'}]}))).rejects.toMatchObject({code:'already-exists'})
    const page=await list(call('owner',{...input,cursor:null}))
    expect(page.employees).toEqual([expect.objectContaining({name:'New Employee',employeeNumber:'E-001',mobile:'8765432109',linkedUserId:null,linkedTarangId:null})])
    expect((await database.collection(`editions/${EDITION}/memberships`).get()).size).toBe(2)
    expect((await database.collection('users').get()).size).toBe(2)
    await expect(list(call('associate',{...input,cursor:null}))).rejects.toMatchObject({code:'permission-denied'})
    await reviewCompanyAccountHandler(database)(call('admin',{...input,decision:'REVOKE'},true))
    await expect(list(call('owner',{...input,cursor:null}))).rejects.toMatchObject({code:'permission-denied'})
  })

  it('links only an existing same-company participant with matching verified mobile without granting associate status', async()=>{
    await approve()
    await database.doc('users/associate').update({mobileE164:'+918765432109'})
    await seedUser('outsider','company-b')
    const input={editionId:EDITION,companyId:COMPANY}
    await importCompanyEmployeesHandler(database)(call('owner',{...input,employees:[{name:'Employee Owner',employeeNumber:'E1',mobile:'9876543210'}]}))
    const list=listCompanyEmployeesHandler(database)
    const row=(await list(call('owner',{...input,cursor:null}))).employees[0]
    const link=linkCompanyEmployeeHandler(database)
    await expect(link(call('owner',{...input,employeeId:row.id,userId:'outsider'}))).rejects.toMatchObject({code:'permission-denied'})
    await expect(link(call('owner',{...input,employeeId:row.id,userId:'associate'}))).rejects.toMatchObject({code:'failed-precondition'})
    await expect(link(call('associate',{...input,employeeId:row.id,userId:'owner'}))).rejects.toMatchObject({code:'permission-denied'})
    expect(await link(call('owner',{...input,employeeId:row.id,userId:'owner'}))).toMatchObject({linkedTarangId:'TRG-OWNER'})
    expect(await link(call('owner',{...input,employeeId:row.id,userId:'owner'}))).toMatchObject({linkedTarangId:'TRG-OWNER'})
    expect((await list(call('owner',{...input,cursor:null}))).employees[0]).toMatchObject({linkedUserId:'owner',linkedTarangId:'TRG-OWNER'})
    expect((await database.collection(`editions/${EDITION}/companyAccounts/${COMPANY}/associates`).get()).empty).toBe(true)
    expect((await database.collection(`editions/${EDITION}/eventRegistrations`).get()).empty).toBe(true)
  })

  it('requires authenticated eligible matching membership for onboarding', async () => {
    const handler = requestCompanyAccountHandler(database)
    await expect(handler(call(null, { editionId: EDITION, companyId: COMPANY }))).rejects.toMatchObject({ code: 'unauthenticated' })
    await database.doc(`editions/${EDITION}/memberships/owner`).update({ companyId: 'other' })
    await expect(handler(call('owner', { editionId: EDITION, companyId: COMPANY }))).rejects.toMatchObject({ code: 'permission-denied' })
  })

  it('creates one pending account and admin approval grants an explicit role', async () => {
    const requestAccount = requestCompanyAccountHandler(database); const review = reviewCompanyAccountHandler(database)
    const first = await requestAccount(call('owner', { editionId: EDITION, companyId: COMPANY })); const retry = await requestAccount(call('owner', { editionId: EDITION, companyId: COMPANY }))
    expect(first.status).toBe('PENDING'); expect(retry.status).toBe('PENDING')
    await expect(review(call('not-admin', { editionId: EDITION, companyId: COMPANY, decision: 'APPROVE' }))).rejects.toMatchObject({ code: 'permission-denied' })
    await review(call('admin', { editionId: EDITION, companyId: COMPANY, decision: 'APPROVE' }, true))
    expect((await database.doc(`editions/${EDITION}/companyAccounts/${COMPANY}/roleAssignments/owner`).get()).data()).toMatchObject({ role: 'COMPANY_ADMIN', status: 'ACTIVE' })
  })

  it('loads the approved requester workspace and hides company data from unassigned users', async () => {
    const getPortal = getCompanyPortalHandler(database)
    await requestCompanyAccountHandler(database)(call('owner', { editionId: EDITION, companyId: COMPANY }))
    expect((await getPortal(call('owner', { editionId: EDITION }))).accounts).toMatchObject([{ status: 'PENDING', role: null }])
    await reviewCompanyAccountHandler(database)(call('admin', { editionId: EDITION, companyId: COMPANY, decision: 'APPROVE' }, true))
    expect((await getPortal(call('owner', { editionId: EDITION }))).accounts).toMatchObject([{ companyId: COMPANY, status: 'APPROVED', role: 'COMPANY_ADMIN' }])
    expect(await getPortal(call('associate', { editionId: EDITION }))).toEqual({ accounts: [], associates: [], invitations: [], batches: [] })
    await reviewCompanyAccountHandler(database)(call('admin', { editionId: EDITION, companyId: COMPANY, decision: 'REVOKE' }, true))
    await expect(getPortal(call('owner', { editionId: EDITION }))).rejects.toMatchObject({ code: 'permission-denied' })
  })

  it('lists edition members and independent registrations only for an authorized company', async () => {
    await seedUser('outsider', 'company-b')
    const register = createIndividualEventRegistrationHandler(database)
    const ownerEntry = await register(call('owner', { editionId: EDITION, eventId: 'event-a', idempotencyKey: 'request-directory-owner-001' }))
    await register(call('outsider', { editionId: EDITION, eventId: 'event-a', idempotencyKey: 'request-directory-other-001' }))
    const list = listCompanyDirectoryHandler(database)
    const input = { editionId: EDITION, companyId: COMPANY, kind: 'employees', cursor: null }
    await requestCompanyAccountHandler(database)(call('owner', { editionId: EDITION, companyId: COMPANY }))
    await expect(list(call('owner', input))).rejects.toMatchObject({ code: 'permission-denied' })
    await reviewCompanyAccountHandler(database)(call('admin', { editionId: EDITION, companyId: COMPANY, decision: 'APPROVE' }, true))
    const employees = await list(call('owner', input))
    expect(employees.employees.map(row => row.userId).sort()).toEqual(['associate','owner'])
    expect(employees.employees.find(row => row.userId === 'owner')).toMatchObject({ fullName: 'User owner', tarangId: 'TRG-OWNER' })
    expect(employees.nextCursor).toBeNull()
    expect((await list(call('owner', {...input, cursor:'associate'}))).employees.map(row=>row.userId)).toEqual(['owner'])
    const entries = await list(call('owner', {...input, kind:'registrations'}))
    expect(entries.registrations).toEqual([expect.objectContaining({ id: ownerEntry.registration.id, eventName: 'Solo Song', origin: 'PARTICIPANT', status: 'PENDING_PAYMENT' })])
    const expiredRef=database.doc(`editions/${EDITION}/eventRegistrations/${ownerEntry.registration.id}`)
    await expiredRef.update({status:'EXPIRED',paymentStatus:'EXPIRED',expiresAt:null})
    expect((await list(call('owner', {...input, kind:'registrations'}))).registrations).toEqual([])
    await seedUser('admin')
    const adminDirectory = await createAdminRegistrationListHandler(database)(call('admin', {editionId:EDITION,cursor:null},true))
    expect(adminDirectory.rows).toHaveLength(1)
    expect(adminDirectory.rows[0].companyId).toBe('company-b')
    expect((await expiredRef.get()).data()?.status).toBe('EXPIRED')
    await expiredRef.update({status:'CANCELLED',paymentStatus:'EXPIRED',cancelledAt:now(),cancelledByUid:'owner'})
    expect((await list(call('owner', {...input, kind:'registrations'}))).registrations).toEqual([])
    expect((await createAdminRegistrationListHandler(database)(call('admin',{editionId:EDITION,cursor:null},true))).rows).toHaveLength(1)
    expect((await listMyEventRegistrationsHandler(database)(call('owner',{editionId:EDITION}))).registrations).toEqual([])
    expect((await expiredRef.get()).data()?.status).toBe('CANCELLED')
    await database.doc(`editions/${EDITION}/companyBatches/expired-batch`).set({companyId:COMPANY,status:'EXPIRED'})
    expect((await getCompanyPortalHandler(database)(call('owner',{editionId:EDITION}))).batches).toEqual([])
    expect((await database.collection(`editions/${EDITION}/companyAccounts/${COMPANY}/associates`).get()).empty).toBe(true)
    await expect(list(call('associate', input))).rejects.toMatchObject({ code: 'permission-denied' })
    await expect(list(call('owner', {...input, companyId:'company-b'}))).rejects.toMatchObject({ code: 'not-found' })
    await reviewCompanyAccountHandler(database)(call('admin', { editionId: EDITION, companyId: COMPANY, decision: 'REVOKE' }, true))
    await expect(list(call('owner', input))).rejects.toMatchObject({ code: 'permission-denied' })
  })

  it('prevents approval for inactive Company Master and revokes portal authority', async () => {
    const requestAccount = requestCompanyAccountHandler(database); const review = reviewCompanyAccountHandler(database)
    await requestAccount(call('owner', { editionId: EDITION, companyId: COMPANY })); await database.doc(`companies/${COMPANY}`).update({ status: 'INACTIVE' })
    await expect(review(call('admin', { editionId: EDITION, companyId: COMPANY, decision: 'APPROVE' }, true))).rejects.toMatchObject({ code: 'failed-precondition' })
    await database.doc(`companies/${COMPANY}`).update({ status: 'ACTIVE' }); await review(call('admin', { editionId: EDITION, companyId: COMPANY, decision: 'APPROVE' }, true)); await review(call('admin', { editionId: EDITION, companyId: COMPANY, decision: 'REVOKE' }, true))
    await expect(createCompanyInvitationHandler(database)(call('owner', { editionId: EDITION, companyId: COMPANY, type: 'ASSOCIATE', role: null }))).rejects.toMatchObject({ code: 'permission-denied' })
  })

  it('uses single-use expiring tokens and requires matching authenticated membership', async () => {
    await approve(); const createInvite = createCompanyInvitationHandler(database); const accept = acceptCompanyInvitationHandler(database)
    const invitation = await createInvite(call('owner', { editionId: EDITION, companyId: COMPANY, type: 'ASSOCIATE', role: null }))
    await accept(call('associate', { token: invitation.token }))
    expect((await database.doc(`editions/${EDITION}/companyAccounts/${COMPANY}/associates/associate`).get()).data()?.status).toBe('PENDING_VERIFICATION')
    await expect(accept(call('owner', { token: invitation.token }))).rejects.toMatchObject({ code: 'not-found' })
  })

  it('revokes an unused invitation atomically and prevents later acceptance', async () => {
    await approve(); const invitation = await createCompanyInvitationHandler(database)(call('owner', { editionId: EDITION, companyId: COMPANY, type: 'ASSOCIATE', role: null }))
    await revokeCompanyInvitationHandler(database)(call('owner', { editionId: EDITION, companyId: COMPANY, invitationId: invitation.invitationId }))
    await expect(acceptCompanyInvitationHandler(database)(call('associate', { token: invitation.token }))).rejects.toMatchObject({ code: 'not-found' })
    expect((await database.doc(`editions/${EDITION}/companyAccounts/${COMPANY}/invitations/${invitation.invitationId}`).get()).data()?.status).toBe('REVOKED')
  })

  it('rejects cross-company invitation acceptance and expired tokens', async () => {
    await approve(); const createInvite = createCompanyInvitationHandler(database); const accept = acceptCompanyInvitationHandler(database)
    const cross = await createInvite(call('owner', { editionId: EDITION, companyId: COMPANY, type: 'ASSOCIATE', role: null })); await database.doc(`editions/${EDITION}/memberships/associate`).update({ companyId: 'other' })
    await expect(accept(call('associate', { token: cross.token }))).rejects.toMatchObject({ code: 'permission-denied' })
    await database.doc(`editions/${EDITION}/memberships/associate`).update({ companyId: COMPANY }); const expired = await createInvite(call('owner', { editionId: EDITION, companyId: COMPANY, type: 'ASSOCIATE', role: null })); const tokenQuery = await database.collection('companyInvitationTokens').get(); const token = tokenQuery.docs.find((item) => item.data().invitationId === expired.invitationId)!; await token.ref.update({ expiresAt: Timestamp.fromMillis(Date.now() - 1) }); await database.doc(`editions/${EDITION}/companyAccounts/${COMPANY}/invitations/${expired.invitationId}`).update({ expiresAt: Timestamp.fromMillis(Date.now() - 1) })
    await expect(accept(call('associate', { token: expired.token }))).rejects.toMatchObject({ code: 'failed-precondition' })
  })

  it('allows authorized HR verification but rejects forged roles', async () => {
    await approve(); const invite = await createCompanyInvitationHandler(database)(call('owner', { editionId: EDITION, companyId: COMPANY, type: 'ASSOCIATE', role: null })); await acceptCompanyInvitationHandler(database)(call('associate', { token: invite.token }))
    const verify = verifyCompanyAssociateHandler(database); await expect(verify(call('outsider', { editionId: EDITION, companyId: COMPANY, userId: 'associate', decision: 'VERIFY' }))).rejects.toMatchObject({ code: 'permission-denied' })
    await verify(call('owner', { editionId: EDITION, companyId: COMPANY, userId: 'associate', decision: 'VERIFY' })); expect((await database.doc(`editions/${EDITION}/companyAccounts/${COMPANY}/associates/associate`).get()).data()?.status).toBe('VERIFIED')
  })

  it('previews valid items and creates an idempotent payment-ready draft', async () => {
    await approve(); const invite = await createCompanyInvitationHandler(database)(call('owner', { editionId: EDITION, companyId: COMPANY, type: 'ASSOCIATE', role: null })); await acceptCompanyInvitationHandler(database)(call('associate', { token: invite.token })); await verifyCompanyAssociateHandler(database)(call('owner', { editionId: EDITION, companyId: COMPANY, userId: 'associate', decision: 'VERIFY' }))
    const payload = { editionId: EDITION, companyId: COMPANY, items: [{ eventId: 'event-a', participantUserIds: ['associate'] }], idempotencyKey: 'company-batch-request-001' }
    const preview = await previewCompanyBatchHandler(database)(call('owner', payload)); expect(preview).toMatchObject({ totalAmountPaise: 5000, currency: 'INR' }); expect(preview.items[0].valid).toBe(true)
    const create = createCompanyBatchHandler(database); const [first, second] = await Promise.all([create(call('owner', payload)), create(call('owner', payload))]); expect(first.batchId).toBe(second.batchId)
    expect((await database.doc(`editions/${EDITION}/companyBatches/${first.batchId}`).get()).data()).toMatchObject({ status: 'DRAFT', totalAmountPaise: 5000, paymentOrderId: null, expiresAt: null })
    await database.doc(`editions/${EDITION}/events/event-a`).update({ feeAmountPaise: 7500 })
    await updateCompanyBatchHandler(database)(call('owner', { editionId: EDITION, companyId: COMPANY, batchId: first.batchId, items: payload.items }))
    expect((await database.doc(`editions/${EDITION}/companyBatches/${first.batchId}`).get()).data()).toMatchObject({ status: 'DRAFT', totalAmountPaise: 7500, expiresAt: null })
  })

  it('prevents editing a submitted batch or another creator draft', async () => {
    await approve(); const invite = await createCompanyInvitationHandler(database)(call('owner', { editionId: EDITION, companyId: COMPANY, type: 'ASSOCIATE', role: null })); await acceptCompanyInvitationHandler(database)(call('associate', { token: invite.token })); await verifyCompanyAssociateHandler(database)(call('owner', { editionId: EDITION, companyId: COMPANY, userId: 'associate', decision: 'VERIFY' }))
    const payload = { editionId: EDITION, companyId: COMPANY, items: [{ eventId: 'event-a', participantUserIds: ['associate'] }], idempotencyKey: 'company-batch-edit-001' }
    const created = await createCompanyBatchHandler(database)(call('owner', payload)); const update = updateCompanyBatchHandler(database)
    await database.doc(`editions/${EDITION}/companyBatches/${created.batchId}`).update({ createdByUid: 'another-user' })
    await expect(update(call('owner', { editionId: EDITION, companyId: COMPANY, batchId: created.batchId, items: payload.items }))).rejects.toMatchObject({ code: 'permission-denied' })
    await database.doc(`editions/${EDITION}/companyBatches/${created.batchId}`).update({ createdByUid: 'owner', status: 'AWAITING_CONSENT' })
    await expect(update(call('owner', { editionId: EDITION, companyId: COMPANY, batchId: created.batchId, items: payload.items }))).rejects.toMatchObject({ code: 'failed-precondition' })
  })

  it('returns partial validation failures without creating a batch', async () => {
    await approve(); const payload = { editionId: EDITION, companyId: COMPANY, items: [{ eventId: 'event-a', participantUserIds: ['associate'] }], idempotencyKey: 'company-batch-invalid-001' }
    const preview = await previewCompanyBatchHandler(database)(call('owner', payload)); expect(preview.items[0].valid).toBe(false)
    await expect(createCompanyBatchHandler(database)(call('owner', payload))).rejects.toMatchObject({ code: 'failed-precondition' })
    expect((await database.collection(`editions/${EDITION}/companyBatches`).get()).empty).toBe(true)
  })
})
