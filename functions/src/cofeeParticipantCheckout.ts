import { warn } from 'firebase-functions/logger'
import type { Firestore } from 'firebase-admin/firestore'
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import { isRecord, requireAdminUid, requireAuthenticatedUid, requireEligibleGlobalUser, throwSanitizedCallableError } from './backendValidation'
import { requireMembership } from './eventRegistrationState'
import { requireTestAccess } from './testEditionAccess'
import { parseParticipantCheckoutInput } from './participantCheckout'
import { canRecoverSandboxOrder, getSandboxParticipantOrder, listSandboxParticipantOrders, recoverSandboxParticipantOrder, reconcileSandboxParticipantOrder, reserveSandboxParticipantOrder, submitSandboxParticipantOrder, type SandboxParticipantOrder } from './cofeePaymentFoundation'
import { createCofeeSandboxClient, type CofeeSandboxClient } from './cofeeSandbox'
import { validateFirebaseIdentifier } from '../../src/features/membership/services/membershipValidation'

export type SandboxConfig = { enabled: boolean; editionId: string; branchId: string; publishableKey: string; apiKey: string }
type ConfigReader = () => SandboxConfig
const validId = (value: unknown): value is string => typeof value === 'string' && !validateFirebaseIdentifier(value, 'ID')
function summary(order: SandboxParticipantOrder, admin: boolean) {
  return { id: order.id, registrationIds: order.registrationIds, amountPaise: order.amountPaise, currency: order.currency, status: order.status,
    expiresAt: order.expiresAt.toDate().toISOString(), createdAt: order.createdAt.toDate().toISOString(), recoveryAvailable: admin && canRecoverSandboxOrder(order) }
}

export function cofeeParticipantCheckoutHandler(db: Firestore, readConfig: ConfigReader, clientFactory: (config: SandboxConfig) => CofeeSandboxClient = config => createCofeeSandboxClient(config)) {
  return async (request: CallableRequest<unknown>) => {
    const uid = requireAuthenticatedUid(request)
    const data = request.data
    if (!isRecord(data) || !validId(data.editionId) || !['list', 'create', 'resume', 'check', 'recover'].includes(String(data.action))) throw new HttpsError('invalid-argument', 'Invalid checkout request.')
    const { editionId, action } = data
    const keys = Object.keys(data).sort().join(',')
    if (keys !== (action === 'create' ? 'action,editionId,registrationIds' : action === 'list' ? 'action,editionId' : action === 'recover' ? 'action,confirmedAbsent,editionId,orderId' : 'action,editionId,orderId')) throw new HttpsError('invalid-argument', 'Invalid checkout fields.')
    if ((action === 'resume' || action === 'check' || action === 'recover') && (typeof data.orderId !== 'string' || !/^[a-f0-9]{64}$/.test(data.orderId))) throw new HttpsError('invalid-argument', 'Invalid order reference.')
    const admin = request.auth?.token.admin === true
    if (action === 'recover') {
      requireAdminUid(request)
      if (data.confirmedAbsent !== true) throw new HttpsError('invalid-argument', 'Confirm absence in the Cofee sandbox dashboard first.')
    }
    try {
      const config = readConfig()
      const enabled = config.enabled && config.editionId === editionId && Boolean(config.branchId.trim() && config.apiKey.trim() && config.publishableKey.trim())
      // Return no order metadata when disabled; never expose secret or merchant configuration.
      if (!enabled) {
        if (action === 'list') return { enabled: false, orders: [] }
        throw new HttpsError('failed-precondition', 'Sandbox checkout is not enabled.')
      }
      const [edition, user, member] = await Promise.all([db.doc(`editions/${editionId}`).get(), db.doc(`users/${uid}`).get(), db.doc(`editions/${editionId}/memberships/${uid}`).get()])
      if (edition.data()?.isTest !== true || edition.data()?.isPublic !== false) throw new HttpsError('permission-denied', 'Sandbox checkout requires a private test edition.')
      await requireTestAccess(db, editionId, [uid])
      requireEligibleGlobalUser(user, uid); requireMembership(member, editionId, uid)
      if (action === 'list') return { enabled: true, orders: (await listSandboxParticipantOrders(db, editionId, uid)).map(order => summary(order, admin)) }
      const userData = user.data()!
      const customer = { customer_reference_id: uid, name: userData.fullName as string, email: userData.email as string, mobile: userData.mobileE164 as string }
      const client = clientFactory(config)
      let order = action === 'create'
        ? await reserveSandboxParticipantOrder(db, uid, parseParticipantCheckoutInput({ editionId, registrationIds: data.registrationIds }), config.branchId)
        : await getSandboxParticipantOrder(db, editionId, String(data.orderId), uid)
      if (order.branchId !== config.branchId) throw new HttpsError('failed-precondition', 'Order requires merchant reconciliation.')
      if (action === 'recover') {
        await recoverSandboxParticipantOrder(db, editionId, order.id, uid, client, customer)
      } else if (order.status === 'CREATED' && action !== 'check') {
        try { await submitSandboxParticipantOrder(db, editionId, order.id, client, customer) } catch (error) {
          // A claim may be in flight; never retry a POST here.
          warn('Cofee sandbox submission not verified', { code: error instanceof HttpsError ? error.code : 'unknown' })
        }
      } else if (order.status !== 'CREATED' && !['PAID', 'REFUND_PENDING'].includes(order.status)) {
        try { await reconcileSandboxParticipantOrder(db, editionId, order.id, client) } catch (error) {
          warn('Cofee sandbox reconciliation not verified', { code: error instanceof HttpsError ? error.code : 'unknown' })
          order = await getSandboxParticipantOrder(db, editionId, order.id, uid)
          return { enabled: true, order: summary(order, admin), checkout: null, verificationPending: true }
        }
      }
      order = await getSandboxParticipantOrder(db, editionId, order.id, uid)
      const checkout = action !== 'check' && order.status === 'PENDING' && order.providerOrderId && order.expiresAt.toMillis() > Date.now()
        ? { providerOrderId: order.providerOrderId, publishableKey: config.publishableKey, environment: 'sandbox' as const } : null
      return { enabled: true, order: summary(order, admin), checkout, verificationPending: ['CREATED', 'SUBMITTING', 'CREATE_UNCERTAIN'].includes(order.status) }
    } catch (error) { throwSanitizedCallableError(error, 'Unable to process sandbox checkout.') }
  }
}
