import { readVisibleRegistrationDocuments } from './registrationVisibility'
import { requireTestAccess } from './testEditionAccess'
import { readRequiredModel } from './modelRoles'
import { requireGenderEligibility } from './genderEligibility'
import { createHash, randomBytes } from 'node:crypto'
import { Timestamp, type DocumentData, type DocumentSnapshot, type Firestore, type Transaction } from 'firebase-admin/firestore'
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import { validateCompanyBatchIdempotencyKey, validateCompanyBatchItems, validateInvitationToken } from '../../src/features/companyPortal/services/companyPortalValidation'
import { COMPANY_INVITATION_TYPES, COMPANY_ROLES, type CompanyBatchItemInput, type CompanyRole } from '../../src/features/companyPortal/types/companyPortal'
import { validateFirebaseIdentifier } from '../../src/features/membership/services/membershipValidation'
import { hasExactFields, isRecord, parseCanonicalCompany, requireAdminUid, requireAuthenticatedUid, requireEligibleEdition, requireEligibleGlobalUser, throwSanitizedCallableError } from './backendValidation'
import { parseStoredEvent } from './events'
import { requireMembership, requireRegistrationEvent } from './eventRegistrationState'

const ACCOUNT_FIELDS = ['editionId', 'companyId', 'companyNameSnapshot', 'status', 'requestedByUid', 'approvedByUid', 'createdAt', 'updatedAt', 'reviewedAt'] as const
const ROLE_FIELDS = ['editionId', 'companyId', 'userId', 'role', 'status', 'grantedByUid', 'createdAt', 'updatedAt', 'revokedAt', 'revokedByUid'] as const
const ASSOCIATE_FIELDS = ['editionId', 'companyId', 'userId', 'status', 'invitationId', 'verifiedByUid', 'createdAt', 'updatedAt', 'verifiedAt', 'revokedAt'] as const
const INVITATION_FIELDS = ['id', 'editionId', 'companyId', 'type', 'role', 'status', 'tokenDigest', 'createdByUid', 'acceptedByUid', 'createdAt', 'updatedAt', 'expiresAt', 'acceptedAt', 'revokedAt', 'revokedByUid'] as const
const INVITATION_LIFETIME_DAYS = 7

function invalid(message: string): never { throw new HttpsError('invalid-argument', message) }
function exact(data: Record<string, unknown>, fields: readonly string[]) { if (Object.keys(data).length !== fields.length || !fields.every((field) => field in data)) invalid(`Request data must contain only ${fields.join(', ')}.`) }
function identifier(value: unknown, label: string) { if (typeof value !== 'string') invalid(`${label} is required.`); const error = validateFirebaseIdentifier(value, label); if (error) invalid(error); return value }
function digest(value: string) { return createHash('sha256').update(value).digest('hex') }
function iso(value: unknown) { return value instanceof Timestamp ? value.toDate().toISOString() : null }

export function requireCompanyPortalEdition(snapshot: DocumentSnapshot, editionId: string) {
  requireEligibleEdition(snapshot, editionId)
  const data = snapshot.data() as DocumentData
  if (!isRecord(data.featureFlags) || data.featureFlags.companyPortal !== true) throw new HttpsError('failed-precondition', 'Company Portal is not enabled for this edition.')
}

export function parseCompanyAccount(snapshot: DocumentSnapshot, editionId: string, companyId: string) {
  if (!snapshot.exists) throw new HttpsError('not-found', 'Company Account was not found.')
  const data = snapshot.data() as DocumentData
  if (!hasExactFields(data, ACCOUNT_FIELDS) || data.editionId !== editionId || data.companyId !== companyId || !['PENDING', 'APPROVED', 'REJECTED', 'REVOKED'].includes(data.status) || typeof data.companyNameSnapshot !== 'string' || !(data.createdAt instanceof Timestamp) || !(data.updatedAt instanceof Timestamp)) throw new HttpsError('failed-precondition', 'Company Account data is invalid.')
  return data
}

function parseRole(snapshot: DocumentSnapshot, editionId: string, companyId: string, uid: string) {
  if (!snapshot.exists) throw new HttpsError('permission-denied', 'Verified Company Portal access is required.')
  const data = snapshot.data() as DocumentData
  if (!hasExactFields(data, ROLE_FIELDS) || data.editionId !== editionId || data.companyId !== companyId || data.userId !== uid || !COMPANY_ROLES.includes(data.role) || !['ACTIVE', 'REVOKED'].includes(data.status) || !(data.createdAt instanceof Timestamp) || !(data.updatedAt instanceof Timestamp)) throw new HttpsError('permission-denied', 'Company Portal authorization is invalid.')
  if (data.status !== 'ACTIVE') throw new HttpsError('permission-denied', 'Company Portal access has been revoked.')
  return data.role as CompanyRole
}

export async function requireCompanyAuthority(transaction: Transaction, database: Firestore, editionId: string, companyId: string, uid: string, adminOnly = false) {
  await requireTestAccess(database, editionId, [uid], transaction)
  const accountRef = database.doc(`editions/${editionId}/companyAccounts/${companyId}`)
  const roleRef = accountRef.collection('roleAssignments').doc(uid)
  const companyRef = database.doc(`companies/${companyId}`)
  const userRef = database.doc(`users/${uid}`)
  const [accountSnapshot, roleSnapshot, companySnapshot, userSnapshot] = await Promise.all([transaction.get(accountRef), transaction.get(roleRef), transaction.get(companyRef), transaction.get(userRef)])
  const account = parseCompanyAccount(accountSnapshot, editionId, companyId)
  if (account.status !== 'APPROVED') throw new HttpsError('permission-denied', 'Company Account is not approved.')
  const role = parseRole(roleSnapshot, editionId, companyId, uid)
  requireEligibleGlobalUser(userSnapshot, uid)
  if (adminOnly && role !== 'COMPANY_ADMIN') throw new HttpsError('permission-denied', 'Company administrator authorization is required.')
  const company = parseCanonicalCompany(companySnapshot, companyId)
  if (company.status !== 'ACTIVE') throw new HttpsError('failed-precondition', 'Company Master is inactive.')
  return { account, role, company }
}

export function requestCompanyAccountHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>) => {
    const uid = requireAuthenticatedUid(request)
    if (!isRecord(request.data)) invalid('Edition and company are required.')
    exact(request.data, ['editionId', 'companyId'])
    const editionId = identifier(request.data.editionId, 'Edition ID'); const companyId = identifier(request.data.companyId, 'Company ID')
    try {
      const userRef = database.doc(`users/${uid}`); const editionRef = database.doc(`editions/${editionId}`); const companyRef = database.doc(`companies/${companyId}`); const membershipRef = database.doc(`editions/${editionId}/memberships/${uid}`); const accountRef = database.doc(`editions/${editionId}/companyAccounts/${companyId}`)
      return await database.runTransaction(async (transaction) => {
        const [user, edition, companySnapshot, membershipSnapshot, accountSnapshot] = await Promise.all([transaction.get(userRef), transaction.get(editionRef), transaction.get(companyRef), transaction.get(membershipRef), transaction.get(accountRef)])
        await requireTestAccess(database, editionId, [uid], transaction)
        requireEligibleGlobalUser(user, uid); requireCompanyPortalEdition(edition, editionId)
        const company = parseCanonicalCompany(companySnapshot, companyId); if (company.status !== 'ACTIVE') throw new HttpsError('failed-precondition', 'Company Master is inactive.')
        const membership = requireMembership(membershipSnapshot, editionId, uid); if (membership.companyId !== companyId) throw new HttpsError('permission-denied', 'Your edition membership is not associated with this company.')
        if (accountSnapshot.exists) { const existing = parseCompanyAccount(accountSnapshot, editionId, companyId); if (existing.requestedByUid !== uid) throw new HttpsError('already-exists', 'A Company Account request already exists.'); return { editionId, companyId, status: existing.status } }
        const now = Timestamp.now(); transaction.create(accountRef, { editionId, companyId, companyNameSnapshot: company.name, status: 'PENDING', requestedByUid: uid, approvedByUid: null, createdAt: now, updatedAt: now, reviewedAt: null })
        return { editionId, companyId, status: 'PENDING' as const }
      })
    } catch (error) { throwSanitizedCallableError(error, 'Unable to request Company Portal access.') }
  }
}

export function reviewCompanyAccountHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>) => {
    const adminUid = requireAdminUid(request)
    if (!isRecord(request.data)) invalid('Edition, company and decision are required.')
    exact(request.data, ['editionId', 'companyId', 'decision'])
    const editionId = identifier(request.data.editionId, 'Edition ID'); const companyId = identifier(request.data.companyId, 'Company ID')
    if (!['APPROVE', 'REJECT', 'REVOKE'].includes(String(request.data.decision))) invalid('Decision is invalid.')
    const decision = request.data.decision as 'APPROVE' | 'REJECT' | 'REVOKE'
    try {
      const accountRef = database.doc(`editions/${editionId}/companyAccounts/${companyId}`); const companyRef = database.doc(`companies/${companyId}`)
      return await database.runTransaction(async (transaction) => {
        const [accountSnapshot, companySnapshot] = await Promise.all([transaction.get(accountRef), transaction.get(companyRef)])
        const account = parseCompanyAccount(accountSnapshot, editionId, companyId); const company = parseCanonicalCompany(companySnapshot, companyId)
        if (decision === 'APPROVE' && company.status !== 'ACTIVE') throw new HttpsError('failed-precondition', 'Inactive companies cannot be approved.')
        const expected = decision === 'REVOKE' ? 'APPROVED' : 'PENDING'; if (account.status !== expected) { const target = decision === 'APPROVE' ? 'APPROVED' : decision === 'REJECT' ? 'REJECTED' : 'REVOKED'; if (account.status === target) return { editionId, companyId, status: target }; throw new HttpsError('failed-precondition', 'Company Account is no longer in the required state.') }
        const now = Timestamp.now(); const status = decision === 'APPROVE' ? 'APPROVED' : decision === 'REJECT' ? 'REJECTED' : 'REVOKED'
        transaction.update(accountRef, { status, approvedByUid: decision === 'APPROVE' ? adminUid : account.approvedByUid, reviewedAt: now, updatedAt: now })
        const roleRef = accountRef.collection('roleAssignments').doc(account.requestedByUid)
        if (decision === 'APPROVE') transaction.set(roleRef, { editionId, companyId, userId: account.requestedByUid, role: 'COMPANY_ADMIN', status: 'ACTIVE', grantedByUid: adminUid, createdAt: now, updatedAt: now, revokedAt: null, revokedByUid: null })
        if (decision === 'REVOKE') transaction.set(roleRef, { status: 'REVOKED', updatedAt: now, revokedAt: now, revokedByUid: adminUid }, { merge: true })
        return { editionId, companyId, status }
      })
    } catch (error) { throwSanitizedCallableError(error, 'Unable to review Company Account.') }
  }
}

export function listCompanyAccountsForAdminHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>) => {
    requireAdminUid(request)
    if (!isRecord(request.data)) invalid('Edition ID is required.'); exact(request.data, ['editionId']); const editionId = identifier(request.data.editionId, 'Edition ID')
    const snapshot = await database.collection(`editions/${editionId}/companyAccounts`).limit(100).get()
    const accounts = snapshot.docs.map(doc => ({ id: doc.id, data: parseCompanyAccount(doc, editionId, doc.id) }))
    const ids = [...new Set(accounts.map(account => account.data.requestedByUid))]
    const users = ids.length ? await database.getAll(...ids.map(uid => database.doc(`users/${uid}`))) : []
    const names = new Map(users.map(user => [user.id, typeof user.data()?.fullName === 'string' ? user.data()?.fullName as string : null]))
    return { accounts: accounts.map(({ id, data }) => ({ editionId, companyId: id, companyName: data.companyNameSnapshot, status: data.status, requestedByUid: data.requestedByUid, requesterName: names.get(data.requestedByUid) ?? null, approvedByUid: data.approvedByUid, reviewedAt: iso(data.reviewedAt), role: null })) }
  }
}

export function createCompanyInvitationHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>) => {
    const uid = requireAuthenticatedUid(request)
    if (!isRecord(request.data)) invalid('Edition, company and invitation type are required.'); exact(request.data, ['editionId', 'companyId', 'type', 'role'])
    const editionId = identifier(request.data.editionId, 'Edition ID'); const companyId = identifier(request.data.companyId, 'Company ID')
    if (!COMPANY_INVITATION_TYPES.includes(request.data.type as never)) invalid('Invitation type is invalid.')
    const type = request.data.type as 'ASSOCIATE' | 'REPRESENTATIVE'; const role = request.data.role
    if ((type === 'REPRESENTATIVE' && !COMPANY_ROLES.includes(role as never)) || (type === 'ASSOCIATE' && role !== null)) invalid('Invitation role is invalid.')
    const token = randomBytes(32).toString('base64url'); const tokenDigest = digest(token); const invitationRef = database.collection(`editions/${editionId}/companyAccounts/${companyId}/invitations`).doc(); const tokenRef = database.doc(`companyInvitationTokens/${tokenDigest}`)
    try {
      await database.runTransaction(async (transaction) => {
        await requireCompanyAuthority(transaction, database, editionId, companyId, uid, type === 'REPRESENTATIVE')
        const tokenSnapshot = await transaction.get(tokenRef); if (tokenSnapshot.exists) throw new HttpsError('already-exists', 'Unable to create a unique invitation.')
        const now = Timestamp.now(); const expiresAt = Timestamp.fromMillis(now.toMillis() + INVITATION_LIFETIME_DAYS * 86_400_000)
        const document = { id: invitationRef.id, editionId, companyId, type, role: type === 'REPRESENTATIVE' ? role : null, status: 'ACTIVE', tokenDigest, createdByUid: uid, acceptedByUid: null, createdAt: now, updatedAt: now, expiresAt, acceptedAt: null, revokedAt: null, revokedByUid: null }
        transaction.create(invitationRef, document); transaction.create(tokenRef, { editionId, companyId, invitationId: invitationRef.id, tokenDigest, createdAt: now, expiresAt })
      })
      return { editionId, companyId, invitationId: invitationRef.id, token, expiresAt: new Date(Date.now() + INVITATION_LIFETIME_DAYS * 86_400_000).toISOString() }
    } catch (error) { throwSanitizedCallableError(error, 'Unable to create invitation.') }
  }
}

function parseInvitation(snapshot: DocumentSnapshot, editionId: string, companyId: string, invitationId: string) {
  if (!snapshot.exists) throw new HttpsError('not-found', 'Invitation was not found.')
  const data = snapshot.data() as DocumentData
  if (!hasExactFields(data, INVITATION_FIELDS) || data.id !== invitationId || data.editionId !== editionId || data.companyId !== companyId || !COMPANY_INVITATION_TYPES.includes(data.type) || !['ACTIVE', 'ACCEPTED', 'REVOKED'].includes(data.status) || !(data.createdAt instanceof Timestamp) || !(data.updatedAt instanceof Timestamp) || !(data.expiresAt instanceof Timestamp)) throw new HttpsError('failed-precondition', 'Invitation data is invalid.')
  return data
}

export function acceptCompanyInvitationHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>) => {
    const uid = requireAuthenticatedUid(request); if (!isRecord(request.data)) invalid('Invitation token is required.'); exact(request.data, ['token'])
    if (typeof request.data.token !== 'string' || validateInvitationToken(request.data.token)) invalid('Invitation token is invalid.')
    const tokenDigest = digest(request.data.token); const tokenRef = database.doc(`companyInvitationTokens/${tokenDigest}`)
    try {
      return await database.runTransaction(async (transaction) => {
        const tokenSnapshot = await transaction.get(tokenRef); const tokenData = tokenSnapshot.data()
        if (!tokenSnapshot.exists || !tokenData || tokenData.tokenDigest !== tokenDigest || typeof tokenData.editionId !== 'string' || typeof tokenData.companyId !== 'string' || typeof tokenData.invitationId !== 'string' || !(tokenData.expiresAt instanceof Timestamp)) throw new HttpsError('not-found', 'Invitation is invalid or unavailable.')
        const invitationRef = database.doc(`editions/${tokenData.editionId}/companyAccounts/${tokenData.companyId}/invitations/${tokenData.invitationId}`); const userRef = database.doc(`users/${uid}`); const membershipRef = database.doc(`editions/${tokenData.editionId}/memberships/${uid}`); const accountRef = database.doc(`editions/${tokenData.editionId}/companyAccounts/${tokenData.companyId}`); const companyRef = database.doc(`companies/${tokenData.companyId}`)
        const [invitationSnapshot, userSnapshot, membershipSnapshot, accountSnapshot, companySnapshot] = await Promise.all([transaction.get(invitationRef), transaction.get(userRef), transaction.get(membershipRef), transaction.get(accountRef), transaction.get(companyRef)])
        await requireTestAccess(database, tokenData.editionId, [uid], transaction)
        requireEligibleGlobalUser(userSnapshot, uid); const invitation = parseInvitation(invitationSnapshot, tokenData.editionId, tokenData.companyId, tokenData.invitationId); const account = parseCompanyAccount(accountSnapshot, tokenData.editionId, tokenData.companyId); const company = parseCanonicalCompany(companySnapshot, tokenData.companyId)
        if (account.status !== 'APPROVED' || company.status !== 'ACTIVE') throw new HttpsError('failed-precondition', 'Company Portal access is unavailable.')
        if (invitation.status === 'ACCEPTED' && invitation.acceptedByUid === uid) return { editionId: tokenData.editionId, companyId: tokenData.companyId, type: invitation.type, status: 'ACCEPTED' as const }
        if (invitation.status !== 'ACTIVE' || invitation.expiresAt.toMillis() <= Date.now()) throw new HttpsError('failed-precondition', 'Invitation has expired or been revoked.')
        const membership = requireMembership(membershipSnapshot, tokenData.editionId, uid); if (membership.companyId !== tokenData.companyId) throw new HttpsError('permission-denied', 'Your edition membership does not match this company.')
        const now = Timestamp.now()
        if (invitation.type === 'REPRESENTATIVE') {
          const roleRef = accountRef.collection('roleAssignments').doc(uid); const roleSnapshot = await transaction.get(roleRef)
          if (roleSnapshot.exists) { const existingRole = parseRole(roleSnapshot, tokenData.editionId, tokenData.companyId, uid); if (existingRole !== invitation.role) throw new HttpsError('failed-precondition', 'Existing company role conflicts with this invitation.') }
          else transaction.create(roleRef, { editionId: tokenData.editionId, companyId: tokenData.companyId, userId: uid, role: invitation.role, status: 'ACTIVE', grantedByUid: invitation.createdByUid, createdAt: now, updatedAt: now, revokedAt: null, revokedByUid: null })
        } else {
          const associateRef = accountRef.collection('associates').doc(uid); const associateSnapshot = await transaction.get(associateRef)
          if (associateSnapshot.exists) throw new HttpsError('already-exists', 'Associate status already exists for this company.')
          transaction.create(associateRef, { editionId: tokenData.editionId, companyId: tokenData.companyId, userId: uid, status: 'PENDING_VERIFICATION', invitationId: invitation.id, verifiedByUid: null, createdAt: now, updatedAt: now, verifiedAt: null, revokedAt: null })
        }
        transaction.update(invitationRef, { status: 'ACCEPTED', acceptedByUid: uid, acceptedAt: now, updatedAt: now }); transaction.delete(tokenRef)
        return { editionId: tokenData.editionId, companyId: tokenData.companyId, type: invitation.type, status: 'ACCEPTED' as const }
      })
    } catch (error) { throwSanitizedCallableError(error, 'Unable to accept invitation.') }
  }
}

export function revokeCompanyInvitationHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>) => {
    const uid = requireAuthenticatedUid(request); if (!isRecord(request.data)) invalid('Edition, company and invitation are required.'); exact(request.data, ['editionId', 'companyId', 'invitationId'])
    const editionId = identifier(request.data.editionId, 'Edition ID'); const companyId = identifier(request.data.companyId, 'Company ID'); const invitationId = identifier(request.data.invitationId, 'Invitation ID')
    try {
      const invitationRef = database.doc(`editions/${editionId}/companyAccounts/${companyId}/invitations/${invitationId}`)
      return await database.runTransaction(async (transaction) => {
        await requireCompanyAuthority(transaction, database, editionId, companyId, uid)
        const invitationSnapshot = await transaction.get(invitationRef); const invitation = parseInvitation(invitationSnapshot, editionId, companyId, invitationId)
        if (invitation.status === 'REVOKED') return { editionId, companyId, invitationId, status: 'REVOKED' as const }
        if (invitation.status !== 'ACTIVE') throw new HttpsError('failed-precondition', 'Accepted invitations cannot be revoked.')
        const tokenRef = database.doc(`companyInvitationTokens/${invitation.tokenDigest}`); const tokenSnapshot = await transaction.get(tokenRef)
        if (!tokenSnapshot.exists || tokenSnapshot.data()?.invitationId !== invitationId) throw new HttpsError('failed-precondition', 'Invitation token state is inconsistent.')
        const now = Timestamp.now(); transaction.update(invitationRef, { status: 'REVOKED', revokedAt: now, revokedByUid: uid, updatedAt: now }); transaction.delete(tokenRef)
        return { editionId, companyId, invitationId, status: 'REVOKED' as const }
      })
    } catch (error) { throwSanitizedCallableError(error, 'Unable to revoke invitation.') }
  }
}

export function verifyCompanyAssociateHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>) => {
    const uid = requireAuthenticatedUid(request); if (!isRecord(request.data)) invalid('Edition, company, associate and decision are required.'); exact(request.data, ['editionId', 'companyId', 'userId', 'decision'])
    const editionId = identifier(request.data.editionId, 'Edition ID'); const companyId = identifier(request.data.companyId, 'Company ID'); const userId = identifier(request.data.userId, 'Associate user ID')
    if (!['VERIFY', 'REVOKE'].includes(String(request.data.decision))) invalid('Decision is invalid.')
    const decision = request.data.decision as 'VERIFY' | 'REVOKE'
    try {
      const associateRef = database.doc(`editions/${editionId}/companyAccounts/${companyId}/associates/${userId}`)
      return await database.runTransaction(async (transaction) => {
        await requireCompanyAuthority(transaction, database, editionId, companyId, uid)
        const associateSnapshot = await transaction.get(associateRef); if (!associateSnapshot.exists) throw new HttpsError('not-found', 'Associate was not found.')
        const data = associateSnapshot.data() as DocumentData
        if (!hasExactFields(data, ASSOCIATE_FIELDS) || data.editionId !== editionId || data.companyId !== companyId || data.userId !== userId || !['PENDING_VERIFICATION', 'VERIFIED', 'REVOKED'].includes(data.status)) throw new HttpsError('failed-precondition', 'Associate data is invalid.')
        const target = decision === 'VERIFY' ? 'VERIFIED' : 'REVOKED'; if (data.status === target) return { editionId, companyId, userId, status: target }
        if (decision === 'VERIFY' && data.status !== 'PENDING_VERIFICATION') throw new HttpsError('failed-precondition', 'Only pending associates can be verified.')
        const now = Timestamp.now(); transaction.update(associateRef, { status: target, verifiedByUid: decision === 'VERIFY' ? uid : data.verifiedByUid, verifiedAt: decision === 'VERIFY' ? now : data.verifiedAt, revokedAt: decision === 'REVOKE' ? now : null, updatedAt: now })
        return { editionId, companyId, userId, status: target }
      })
    } catch (error) { throwSanitizedCallableError(error, 'Unable to update associate verification.') }
  }
}

export function getCompanyPortalHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>) => {
    const uid = requireAuthenticatedUid(request); if (!isRecord(request.data)) invalid('Edition ID is required.'); exact(request.data, ['editionId']); const editionId = identifier(request.data.editionId, 'Edition ID')
    try {
      await requireTestAccess(database, editionId, [uid])
      requireEligibleGlobalUser(await database.doc(`users/${uid}`).get(), uid)
      const roles = await database.collectionGroup('roleAssignments').where('editionId', '==', editionId).where('userId', '==', uid).limit(10).get()
      const accounts = [] as Array<Record<string, unknown>>; const associates = [] as Array<Record<string, unknown>>; const invitations = [] as Array<Record<string, unknown>>; const batches = [] as Array<Record<string, unknown>>
      for (const roleDoc of roles.docs) {
        const companyId = roleDoc.ref.parent.parent?.id; if (!companyId) continue
        const [accountSnapshot, companySnapshot] = await Promise.all([database.doc(`editions/${editionId}/companyAccounts/${companyId}`).get(), database.doc(`companies/${companyId}`).get()])
        const account = parseCompanyAccount(accountSnapshot, editionId, companyId); const role = parseRole(roleDoc, editionId, companyId, uid); const company = parseCanonicalCompany(companySnapshot, companyId)
        if (account.status !== 'APPROVED' || company.status !== 'ACTIVE') continue
        accounts.push({ editionId, companyId, companyName: company.name, status: account.status, requestedByUid: account.requestedByUid, approvedByUid: account.approvedByUid, reviewedAt: iso(account.reviewedAt), role })
        const [associateDocs, invitationDocs, batchDocs] = await Promise.all([accountSnapshot.ref.collection('associates').limit(100).get(), accountSnapshot.ref.collection('invitations').orderBy('createdAt', 'desc').limit(50).get(), readVisibleRegistrationDocuments(database.collection(`editions/${editionId}/companyBatches`).where('companyId', '==', companyId))])
        for (const item of associateDocs.docs) { const data = item.data(); const [user, membership] = await Promise.all([database.doc(`users/${item.id}`).get(), database.doc(`editions/${editionId}/memberships/${item.id}`).get()]); const parsedMembership = requireMembership(membership, editionId, item.id); associates.push({ editionId, companyId, userId: item.id, fullName: user.data()?.fullName ?? 'Associate', tarangId: parsedMembership.tarangId, status: data.status, verifiedByUid: data.verifiedByUid ?? null }) }
        for (const item of invitationDocs.docs) { const data = parseInvitation(item, editionId, companyId, item.id); invitations.push({ id: item.id, editionId, companyId, type: data.type, status: data.status, expiresAt: iso(data.expiresAt), acceptedByUid: data.acceptedByUid }) }
        for (const item of batchDocs) { const data = item.data(); batches.push({ id: item.id, editionId, companyId, ...(data.registrationMode==='HR_ROSTER'?{registrationMode:'HR_ROSTER' as const}:{}), status: data.status, itemCount: data.itemCount, totalAmountPaise: data.totalAmountPaise, currency: data.currency, paymentOrderId: data.paymentOrderId, expiresAt: iso(data.expiresAt), registrationIds: Array.isArray(data.registrationIds) ? data.registrationIds : [], consentRequiredCount: data.consentRequiredCount ?? 0, consentAcceptedCount: data.consentAcceptedCount ?? 0, consentDeclinedCount: data.consentDeclinedCount ?? 0, failureReason: data.failureReason ?? null, items: Array.isArray(data.items) ? data.items : [] }) }
      }
      const pending = await database.collection(`editions/${editionId}/companyAccounts`).where('requestedByUid', '==', uid).limit(10).get()
      for (const item of pending.docs) if (!accounts.some((account) => account.companyId === item.id)) { const data = parseCompanyAccount(item, editionId, item.id); accounts.push({ editionId, companyId: item.id, companyName: data.companyNameSnapshot, status: data.status, requestedByUid: uid, approvedByUid: data.approvedByUid, reviewedAt: iso(data.reviewedAt), role: null }) }
      return { accounts, associates, invitations, batches }
    } catch (error) { throwSanitizedCallableError(error, 'Unable to load Company Portal.') }
  }
}

async function validateBatch(database: Firestore, editionId: string, companyId: string, uid: string, items: CompanyBatchItemInput[]) {
  const results = [] as Array<{ index: number; eventId: string; valid: boolean; message: string | null; amountPaise: number | null }>
  for (const [index, item] of items.entries()) {
    try {
      const eventSnapshot = await database.doc(`editions/${editionId}/events/${item.eventId}`).get(); const parsed = parseStoredEvent(eventSnapshot, editionId, item.eventId); const event = requireRegistrationEvent(eventSnapshot, editionId, item.eventId, new Date())
      if ((parsed.input.type === 'INDIVIDUAL' && item.participantUserIds.length !== 1) || item.participantUserIds.length < event.minParticipants || (event.maxParticipants !== null && item.participantUserIds.length > event.maxParticipants)) throw new HttpsError('failed-precondition', 'Participant count does not match the event.')
      await requireTestAccess(database, editionId, item.participantUserIds)
      await requireGenderEligibility(database, event, editionId, item.participantUserIds)
      if (event.modelRequired) await readRequiredModel(database, event, item.participantUserIds[0], companyId)
      for (const userId of item.participantUserIds) { const [associate, membership, user] = await Promise.all([database.doc(`editions/${editionId}/companyAccounts/${companyId}/associates/${userId}`).get(), database.doc(`editions/${editionId}/memberships/${userId}`).get(), database.doc(`users/${userId}`).get()]); if (!associate.exists || associate.data()?.status !== 'VERIFIED') throw new HttpsError('failed-precondition', 'Every participant must be a verified company associate.'); const member = requireMembership(membership, editionId, userId); if (member.companyId !== companyId) throw new HttpsError('failed-precondition', 'Every participant must belong to this company.'); requireEligibleGlobalUser(user, userId) }
      results.push({ index, eventId: item.eventId, valid: true, message: null, amountPaise: event.feeAmountPaise })
    } catch (error) { results.push({ index, eventId: item.eventId, valid: false, message: error instanceof HttpsError ? error.message : 'Entry could not be validated.', amountPaise: null }) }
  }
  return { editionId, companyId, currency: 'INR' as const, totalAmountPaise: results.reduce((sum, item) => sum + (item.amountPaise ?? 0), 0), items: results, requestedByUid: uid }
}

function parseBatchInput(data: unknown) {
  if (!isRecord(data)) invalid('Edition, company and batch items are required.'); exact(data, ['editionId', 'companyId', 'items', 'idempotencyKey'])
  const editionId = identifier(data.editionId, 'Edition ID'); const companyId = identifier(data.companyId, 'Company ID')
  if (!Array.isArray(data.items)) invalid('Batch items must be a list.')
  const items = data.items.map((item) => { if (!isRecord(item)) invalid('Batch item is invalid.'); exact(item, ['eventId', 'participantUserIds']); if (!Array.isArray(item.participantUserIds) || item.participantUserIds.some((value) => typeof value !== 'string')) invalid('Participant user IDs are invalid.'); return { eventId: identifier(item.eventId, 'Event ID'), participantUserIds: item.participantUserIds.map((value) => identifier(value, 'Participant user ID')) } })
  const itemError = validateCompanyBatchItems(items); if (itemError) invalid(itemError)
  if (typeof data.idempotencyKey !== 'string' || validateCompanyBatchIdempotencyKey(data.idempotencyKey)) invalid('Request key is invalid.')
  return { editionId, companyId, items, idempotencyKey: data.idempotencyKey }
}

function parseBatchUpdateInput(data: unknown) {
  if (!isRecord(data)) invalid('Edition, company, batch and items are required.'); exact(data, ['editionId', 'companyId', 'batchId', 'items'])
  const editionId = identifier(data.editionId, 'Edition ID'); const companyId = identifier(data.companyId, 'Company ID'); const batchId = identifier(data.batchId, 'Batch ID')
  if (!Array.isArray(data.items)) invalid('Batch items must be a list.')
  const items = data.items.map((item) => { if (!isRecord(item)) invalid('Batch item is invalid.'); exact(item, ['eventId', 'participantUserIds']); if (!Array.isArray(item.participantUserIds) || item.participantUserIds.some((value) => typeof value !== 'string')) invalid('Participant user IDs are invalid.'); return { eventId: identifier(item.eventId, 'Event ID'), participantUserIds: item.participantUserIds.map((value) => identifier(value, 'Participant user ID')) } })
  const itemError = validateCompanyBatchItems(items); if (itemError) invalid(itemError)
  return { editionId, companyId, batchId, items }
}

export function previewCompanyBatchHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>) => { const uid = requireAuthenticatedUid(request); const input = parseBatchInput(request.data); await database.runTransaction(async (transaction) => { await requireCompanyAuthority(transaction, database, input.editionId, input.companyId, uid); const edition = await transaction.get(database.doc(`editions/${input.editionId}`)); requireCompanyPortalEdition(edition, input.editionId) }); return validateBatch(database, input.editionId, input.companyId, uid, input.items) }
}

export function createCompanyBatchHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>) => {
    const uid = requireAuthenticatedUid(request); const input = parseBatchInput(request.data)
    try {
      await database.runTransaction(async (transaction) => { await requireCompanyAuthority(transaction, database, input.editionId, input.companyId, uid); const edition = await transaction.get(database.doc(`editions/${input.editionId}`)); requireCompanyPortalEdition(edition, input.editionId) })
      const preview = await validateBatch(database, input.editionId, input.companyId, uid, input.items); if (preview.items.some((item) => !item.valid)) throw new HttpsError('failed-precondition', 'Resolve every batch validation issue before saving.')
      const batchId = digest(`${input.companyId}\u0000${uid}\u0000${input.idempotencyKey}`); const batchRef = database.doc(`editions/${input.editionId}/companyBatches/${batchId}`)
      return await database.runTransaction(async (transaction) => {
        const authority = await requireCompanyAuthority(transaction, database, input.editionId, input.companyId, uid)
        const [edition, existing] = await Promise.all([transaction.get(database.doc(`editions/${input.editionId}`)), transaction.get(batchRef)]); requireCompanyPortalEdition(edition, input.editionId)
        if (existing.exists) { const data = existing.data() as DocumentData; if (data.idempotencyKey !== input.idempotencyKey || data.fingerprint !== JSON.stringify(input.items)) throw new HttpsError('already-exists', 'Request key belongs to another batch.'); return { editionId: input.editionId, companyId: input.companyId, batchId, status: data.status } }
        const now = Timestamp.now()
        transaction.create(batchRef, { id: batchId, editionId: input.editionId, companyId: input.companyId, companyNameSnapshot: authority.company.name, createdByUid: uid, status: 'DRAFT', items: input.items.map((item, index) => ({ ...item, amountPaise: preview.items[index].amountPaise })), itemCount: input.items.length, totalAmountPaise: preview.totalAmountPaise, currency: 'INR', paymentResponsibility: { type: 'COMPANY', companyId: input.companyId, batchId }, paymentOrderId: null, idempotencyKey: input.idempotencyKey, fingerprint: JSON.stringify(input.items), registrationIds: [], consentRequiredCount: 0, consentAcceptedCount: 0, consentDeclinedCount: 0, failureReason: null, submittedAt: null, readyAt: null, createdAt: now, updatedAt: now, expiresAt: null })
        return { editionId: input.editionId, companyId: input.companyId, batchId, status: 'DRAFT' as const }
      })
    } catch (error) { throwSanitizedCallableError(error, 'Unable to create company batch.') }
  }
}

export function updateCompanyBatchHandler(database: Firestore) {
  return async (request: CallableRequest<unknown>) => {
    const uid = requireAuthenticatedUid(request); const input = parseBatchUpdateInput(request.data)
    try {
      await database.runTransaction(async (transaction) => { await requireCompanyAuthority(transaction, database, input.editionId, input.companyId, uid); const edition = await transaction.get(database.doc(`editions/${input.editionId}`)); requireCompanyPortalEdition(edition, input.editionId) })
      const preview = await validateBatch(database, input.editionId, input.companyId, uid, input.items)
      if (preview.items.some((item) => !item.valid)) throw new HttpsError('failed-precondition', 'Resolve every batch validation issue before saving.')
      const batchRef = database.doc(`editions/${input.editionId}/companyBatches/${input.batchId}`)
      return await database.runTransaction(async (transaction) => {
        await requireCompanyAuthority(transaction, database, input.editionId, input.companyId, uid)
        const [edition, batch] = await Promise.all([transaction.get(database.doc(`editions/${input.editionId}`)), transaction.get(batchRef)])
        requireCompanyPortalEdition(edition, input.editionId)
        if (!batch.exists) throw new HttpsError('not-found', 'Company batch was not found.')
        const data = batch.data() as DocumentData
        if (data.id !== input.batchId || data.editionId !== input.editionId || data.companyId !== input.companyId || data.createdByUid !== uid) throw new HttpsError('permission-denied', 'Only the draft creator may edit this batch.')
        if (data.status !== 'DRAFT' || !Array.isArray(data.registrationIds) || data.registrationIds.length > 0) throw new HttpsError('failed-precondition', 'Only an unsubmitted draft batch can be edited.')
        const now = Timestamp.now()
        transaction.update(batchRef, { items: input.items.map((item, index) => ({ ...item, amountPaise: preview.items[index].amountPaise })), itemCount: input.items.length, totalAmountPaise: preview.totalAmountPaise, fingerprint: JSON.stringify(input.items), updatedAt: now, expiresAt: null })
        return { editionId: input.editionId, companyId: input.companyId, batchId: input.batchId, status: 'DRAFT' as const }
      })
    } catch (error) { throwSanitizedCallableError(error, 'Unable to update company batch.') }
  }
}
