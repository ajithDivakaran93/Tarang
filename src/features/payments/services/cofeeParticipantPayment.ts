import { httpsCallable } from 'firebase/functions'
import { functions } from '@/lib/firebase'

export type SandboxOrderStatus = 'CREATED' | 'SUBMITTING' | 'CREATE_UNCERTAIN' | 'PENDING' | 'PAID' | 'REFUND_PENDING'
export interface SandboxOrderSummary {
  id: string; registrationIds: string[]; amountPaise: number; currency: 'INR'; status: SandboxOrderStatus; expiresAt: string; createdAt: string; recoveryAvailable?: boolean
}
export interface SandboxCheckoutSession { providerOrderId: string; publishableKey: string; environment: 'sandbox' }
type ListResult = { enabled: boolean; orders: SandboxOrderSummary[] }
type ActionResult = { enabled: true; order: SandboxOrderSummary; checkout: SandboxCheckoutSession | null; verificationPending: boolean }
type Request = { editionId: string } & ({ action: 'list' } | { action: 'create'; registrationIds: string[] } | { action: 'resume' | 'check'; orderId: string } | { action: 'recover'; orderId: string; confirmedAbsent: true })

const statuses = ['CREATED', 'SUBMITTING', 'CREATE_UNCERTAIN', 'PENDING', 'PAID', 'REFUND_PENDING']
function validOrder(order: SandboxOrderSummary) {
  return typeof order?.id === 'string' && /^[a-f0-9]{64}$/.test(order.id) && statuses.includes(order.status)
    && (order.recoveryAvailable === undefined || typeof order.recoveryAvailable === 'boolean')
    && order.currency === 'INR' && Number.isSafeInteger(order.amountPaise) && order.amountPaise > 0
    && Array.isArray(order.registrationIds) && order.registrationIds.length > 0 && order.registrationIds.length <= 50
    && order.registrationIds.every(id => typeof id === 'string') && Number.isFinite(Date.parse(order.expiresAt)) && Number.isFinite(Date.parse(order.createdAt))
}
async function call<T>(request: Request) {
  return (await httpsCallable<Request, T>(functions, 'cofeeParticipantCheckout', { timeout: 100000 })(request)).data
}
export const cofeeParticipantPayment = {
  async list(editionId: string) {
    const result = await call<ListResult>({ editionId, action: 'list' })
    if (typeof result.enabled !== 'boolean' || !Array.isArray(result.orders) || !result.orders.every(validOrder)) throw new Error('Invalid payment history.')
    return result
  },
  async action(request: Exclude<Request, { action: 'list' }>) {
    const result = await call<ActionResult>(request)
    if (result.enabled !== true || !validOrder(result.order) || ('orderId' in request && result.order.id !== request.orderId)
      || ('registrationIds' in request && (result.order.registrationIds.length !== request.registrationIds.length || !request.registrationIds.every(id => result.order.registrationIds.includes(id))))
      || (result.checkout && (request.action === 'check' || result.order.status !== 'PENDING' || result.checkout.environment !== 'sandbox'
        || !result.checkout.providerOrderId || !result.checkout.publishableKey))) throw new Error('Invalid payment response.')
    return result
  },
}
export type ParticipantPaymentGateway = typeof cofeeParticipantPayment
