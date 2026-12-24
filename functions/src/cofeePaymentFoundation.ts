import { Timestamp, type DocumentReference, type Firestore, type Transaction } from 'firebase-admin/firestore'
import { HttpsError } from 'firebase-functions/v2/https'
import { requireEligibleGlobalUser } from './backendValidation'
import { requireTestAccess } from './testEditionAccess'
import { buildParticipantCheckoutQuote, parseParticipantCheckoutInput } from './participantCheckout'
import { companyCounterRef, eventCounterRef, parseRegistration, participantCounterRef, readCounter, requireMembership, stableKey, writeCounter } from './eventRegistrationState'
import type { EventRegistrationContract } from '../../src/features/registrations/types/eventRegistration'
import { CofeeSandboxHttpError, type CofeeCustomer, type CofeeSandboxClient, type CofeeVerifiedOrder } from './cofeeSandbox'

type Status = 'CREATED' | 'SUBMITTING' | 'CREATE_UNCERTAIN' | 'PENDING' | 'PAID' | 'REFUND_PENDING'
export interface SandboxParticipantOrder {
  id: string; editionId: string; uid: string; registrationIds: string[]; amountPaise: number; currency: 'INR'
  branchId: string; provider: 'COFEE_SANDBOX'; status: Status; providerOrderId: string | null
  recoveryApprovedAt?: Timestamp; recoveryApprovedByUid?: string
  expiresAt: Timestamp; createdAt: Timestamp; updatedAt: Timestamp; paidAt: Timestamp | null
}
const orderRef = (db: Firestore, editionId: string, id: string) => db.doc(`editions/${editionId}/paymentOrders/${id}`)
const regRef = (db: Firestore, editionId: string, id: string) => db.doc(`editions/${editionId}/eventRegistrations/${id}`)
const fail = (message: string) => new HttpsError('failed-precondition', message)
function readOrder(data: unknown, editionId: string, id: string): SandboxParticipantOrder {
  const o = data as SandboxParticipantOrder | undefined
  if (!o || o.id !== id || o.editionId !== editionId || o.provider !== 'COFEE_SANDBOX' || o.currency !== 'INR'
    || !['CREATED','SUBMITTING','CREATE_UNCERTAIN','PENDING','PAID','REFUND_PENDING'].includes(o.status)
    || typeof o.uid !== 'string' || typeof o.branchId !== 'string' || !o.branchId || !Number.isSafeInteger(o.amountPaise) || o.amountPaise <= 0
    || !(o.expiresAt instanceof Timestamp) || !(o.createdAt instanceof Timestamp) || !(o.updatedAt instanceof Timestamp)
    || (o.providerOrderId !== null && (typeof o.providerOrderId !== 'string' || !o.providerOrderId))
    || ((o.recoveryApprovedAt !== undefined || o.recoveryApprovedByUid !== undefined) && (!(o.recoveryApprovedAt instanceof Timestamp) || o.recoveryApprovedByUid !== o.uid))
    || (o.paidAt !== null && !(o.paidAt instanceof Timestamp))) throw fail('Invalid payment order.')
  const input = parseParticipantCheckoutInput({ editionId, registrationIds: o.registrationIds })
  if (id !== stableKey('cofee-participant-v1', editionId, o.uid, JSON.stringify(input.registrationIds))) throw fail('Invalid payment order identity.')
  return o
}
function counterChanges(db: Firestore, entries: EventRegistrationContract[]) {
  const changes = new Map<string, { ref: DocumentReference; identity: { editionId: string; eventId: string; userId?: string; companyId?: string }; count: number }>()
  function add(ref: DocumentReference, identity: { editionId: string; eventId: string; userId?: string; companyId?: string }) {
    const existing = changes.get(ref.path)
    if (existing) existing.count++
    else changes.set(ref.path, { ref, identity, count: 1 })
  }
  for (const entry of entries) {
    const { editionId, eventId, companyId } = entry
    add(eventCounterRef(db, editionId, eventId), { editionId, eventId })
    add(companyCounterRef(db, editionId, eventId, companyId), { editionId, eventId, companyId })
    for (const userId of entry.confirmedParticipantIds) add(participantCounterRef(db, editionId, eventId, userId), { editionId, eventId, userId })
  }
  if (changes.size > 400) throw fail('Checkout selection exceeds the atomic settlement limit.')
  return [...changes.values()]
}
// Internal only. Future callable must supply the authenticated UID and managed branch configuration.
export async function reserveSandboxParticipantOrder(db: Firestore, uid: string, rawInput: unknown, branchId: string) {
  const { editionId, registrationIds } = parseParticipantCheckoutInput(rawInput)
  if (!branchId.trim()) throw fail('Sandbox branch required.')
  const id = stableKey('cofee-participant-v1', editionId, uid, JSON.stringify(registrationIds))
  const ref = orderRef(db, editionId, id)
  return db.runTransaction(async tx => {
    const [edition, user, member, existing, ...regs] = await Promise.all([
      tx.get(db.doc(`editions/${editionId}`)), tx.get(db.doc(`users/${uid}`)), tx.get(db.doc(`editions/${editionId}/memberships/${uid}`)),
      tx.get(ref), ...registrationIds.map(r => tx.get(regRef(db, editionId, r))),
    ])
    if (edition.data()?.isTest !== true || edition.data()?.isPublic !== false) throw fail('Sandbox orders require a private test edition.')
    await requireTestAccess(db, editionId, [uid], tx)
    requireEligibleGlobalUser(user, uid); requireMembership(member, editionId, uid)
    const entries = regs.map((r, i) => parseRegistration(r, editionId, registrationIds[i]).contract)
    if (existing.exists) {
      const order = readOrder(existing.data(), editionId, id)
      if (order.uid !== uid || order.branchId !== branchId || entries.some(r => r.paymentOrderId !== id)) throw fail('Order association mismatch.')
      return order
    }
    const now = Timestamp.now()
    const quote = buildParticipantCheckoutQuote(entries, editionId, uid, now.toDate())
    counterChanges(db, entries)
    const order: SandboxParticipantOrder = { id, editionId, uid, registrationIds, amountPaise: quote.amountPaise, currency: 'INR', branchId,
      provider: 'COFEE_SANDBOX', status: 'CREATED', providerOrderId: null, expiresAt: Timestamp.fromDate(new Date(quote.expiresAt)), createdAt: now, updatedAt: now, paidAt: null }
    tx.create(ref, order)
    for (const reg of regs) tx.update(reg.ref, { paymentOrderId: id, updatedAt: now })
    return order
  })
}

async function applyLookup(db: Firestore, tx: Transaction, order: SandboxParticipantOrder, verified: CofeeVerifiedOrder) {
  const ref = orderRef(db, order.editionId, order.id)
  if (order.providerOrderId && order.providerOrderId !== verified.providerOrderId) throw fail('Provider order mismatch.')
  if (order.status === 'PAID' || order.status === 'REFUND_PENDING') return order.status
  const now = Timestamp.now()
  const providerOrderId = verified.providerOrderId
  if (!verified.paidAt) {
    tx.update(ref, { status: 'PENDING', providerOrderId, updatedAt: now })
    return 'PENDING'
  }
  const paidAt = Timestamp.fromDate(verified.paidAt)
  if (paidAt.toMillis() > now.toMillis() || paidAt.toMillis() < order.createdAt.toMillis() - 1000) throw fail('Invalid provider payment time.')
  const regs = await Promise.all(order.registrationIds.map(id => tx.get(regRef(db, order.editionId, id))))
  const entries = regs.map((r, i) => parseRegistration(r, order.editionId, order.registrationIds[i]).contract)
  let eligible = order.expiresAt.toMillis() > now.toMillis() && paidAt.toMillis() <= order.expiresAt.toMillis()
    && entries.every(r => r.paymentOrderId === order.id)
  try {
    const quote = buildParticipantCheckoutQuote(entries.map(r => ({ ...r, paymentOrderId: null })), order.editionId, order.uid, now.toDate())
    eligible = eligible && quote.amountPaise === order.amountPaise && quote.expiresAt === order.expiresAt.toDate().toISOString()
  } catch { eligible = false }
  if (!eligible) {
    tx.update(ref, { status: 'REFUND_PENDING', providerOrderId, paidAt, updatedAt: now })
    return 'REFUND_PENDING'
  }
  const changes = counterChanges(db, entries)
  const snapshots = await Promise.all(changes.map(c => tx.get(c.ref)))
  const values = changes.map((c, i) => ({ ...c, value: readCounter(snapshots[i], c.identity) }))
  if (values.some(c => c.value.confirmedEntries + c.count > c.value.heldEntries)) throw fail('Settlement counters are inconsistent.')
  for (const c of values) writeCounter(tx, c.ref, c.identity, { ...c.value, confirmedEntries: c.value.confirmedEntries + c.count }, now)
  for (const reg of regs) tx.update(reg.ref, { status: 'CONFIRMED', paymentStatus: 'PAID', expiresAt: null, updatedAt: now })
  tx.update(ref, { status: 'PAID', providerOrderId, paidAt, updatedAt: now })
  return 'PAID'
}

export function canRecoverSandboxOrder(order: SandboxParticipantOrder) {
  return order.status === 'CREATE_UNCERTAIN' && order.providerOrderId === null && order.paidAt === null
    && order.recoveryApprovedAt === undefined && order.expiresAt.toMillis() > Date.now()
}

// Normal submission never retries an ambiguous POST. Explicit sandbox recovery uses a separate one-time claim.
export async function submitSandboxParticipantOrder(db: Firestore, editionId: string, id: string, client: CofeeSandboxClient, customer: CofeeCustomer, recovery?: { uid: string; updatedAt: Timestamp }) {
  const ref = orderRef(db, editionId, id)
  const order = await db.runTransaction(async tx => {
    const current = readOrder((await tx.get(ref)).data(), editionId, id)
    const eligible = recovery
      ? canRecoverSandboxOrder(current) && current.uid === recovery.uid && current.updatedAt.isEqual(recovery.updatedAt)
      : current.status === 'CREATED'
    if (!eligible || current.expiresAt.toMillis() <= Date.now()) throw fail('Order cannot be submitted.')
    const [edition, user, membership, ...regs] = await Promise.all([
      tx.get(db.doc(`editions/${editionId}`)), tx.get(db.doc(`users/${current.uid}`)),
      tx.get(db.doc(`editions/${editionId}/memberships/${current.uid}`)),
      ...current.registrationIds.map(r => tx.get(regRef(db, editionId, r))),
    ])
    if (edition.data()?.isTest !== true || edition.data()?.isPublic !== false) throw fail('Sandbox orders require a private test edition.')
    await requireTestAccess(db, editionId, [current.uid], tx)
    requireEligibleGlobalUser(user, current.uid); requireMembership(membership, editionId, current.uid)
    const entries = regs.map((r, i) => parseRegistration(r, editionId, current.registrationIds[i]).contract)
    if (entries.some(r => r.paymentOrderId !== id)) throw fail('Order association mismatch.')
    const now = Timestamp.now()
    const quote = buildParticipantCheckoutQuote(entries.map(r => ({ ...r, paymentOrderId: null })), editionId, current.uid, now.toDate())
    if (quote.amountPaise !== current.amountPaise || quote.expiresAt !== current.expiresAt.toDate().toISOString()) throw fail('Order amount or deadline changed.')
    tx.update(ref, { status: 'SUBMITTING', updatedAt: now, ...(recovery ? { recoveryApprovedAt: now, recoveryApprovedByUid: recovery.uid } : {}) })
    return current
  })
  try {
    const created = await client.create(order, customer)
    const verified = await client.lookup(order, created.providerOrderId)
    return await db.runTransaction(async tx => applyLookup(db, tx, readOrder((await tx.get(ref)).data(), editionId, id), verified))
  } catch {
    await db.runTransaction(async tx => {
      const current = readOrder((await tx.get(ref)).data(), editionId, id)
      if (current.status === 'SUBMITTING') tx.update(ref, { status: 'CREATE_UNCERTAIN', updatedAt: Timestamp.now() })
    })
    throw fail('Order submission requires reconciliation.')
  }
}
export async function reconcileSandboxParticipantOrder(db: Firestore, editionId: string, id: string, client: CofeeSandboxClient) {
  const ref = orderRef(db, editionId, id)
  const order = readOrder((await ref.get()).data(), editionId, id)
  if (order.status === 'CREATED') throw fail('Order has not been submitted.')
  if (order.status === 'PAID' || order.status === 'REFUND_PENDING') return order.status
  const verified = await client.lookup(order, order.providerOrderId ?? undefined)
  return db.runTransaction(async tx => applyLookup(db, tx, readOrder((await tx.get(ref)).data(), editionId, id), verified))
}

// Caller must authenticate organizer, require explicit dashboard confirmation, and enforce sandbox configuration.
export async function recoverSandboxParticipantOrder(db: Firestore, editionId: string, id: string, uid: string, client: CofeeSandboxClient, customer: CofeeCustomer) {
  const order = await getSandboxParticipantOrder(db, editionId, id, uid)
  if (!canRecoverSandboxOrder(order)) throw fail('Order is not eligible for one-time sandbox recovery.')
  let verified: CofeeVerifiedOrder
  try { verified = await client.lookup(order) }
  catch (error) {
    if (!(error instanceof CofeeSandboxHttpError) || error.operation !== 'lookup-by-reference' || error.httpStatus !== 404) throw fail('Cofee absence could not be verified. No recovery submitted.')
    return submitSandboxParticipantOrder(db, editionId, id, client, customer, { uid, updatedAt: order.updatedAt })
  }
  // A matching order already exists: reconcile instead of issuing another POST.
  const ref = orderRef(db, editionId, id)
  return db.runTransaction(async tx => applyLookup(db, tx, readOrder((await tx.get(ref)).data(), editionId, id), verified))
}

export async function getSandboxParticipantOrder(db: Firestore, editionId: string, id: string, uid: string) {
  const order = readOrder((await orderRef(db, editionId, id).get()).data(), editionId, id)
  if (order.uid !== uid) throw new HttpsError('permission-denied', 'Payment order is not owned by this participant.')
  return order
}
export async function listSandboxParticipantOrders(db: Firestore, editionId: string, uid: string) {
  const snapshots = await db.collection(`editions/${editionId}/paymentOrders`).where('uid', '==', uid).limit(101).get()
  if (snapshots.size > 100) throw fail('Payment history requires organizer assistance.')
  return snapshots.docs.map(s => readOrder(s.data(), editionId, s.id)).sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis())
}
