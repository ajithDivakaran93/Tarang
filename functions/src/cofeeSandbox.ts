import { warn } from 'firebase-functions/logger'

// No credentials, live URL, webhook or public endpoint in this foundation.
const BASE = 'https://partner-api.sandbox.cofee.life'

export interface CofeeOrderIdentity {
  id: string
  branchId: string
  amountPaise: number
}
export interface CofeeVerifiedOrder { providerOrderId: string; paidAt: Date | null }
export interface CofeeCustomer { customer_reference_id: string; name: string; email: string; mobile: string }

// Exact decimal comparison rather than rounding a potentially mismatched amount.
function paise(value: unknown) {
  if (typeof value !== 'string' && typeof value !== 'number') return null
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(value))
  if (!match) return null
  const amount = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  return Number.isSafeInteger(amount) ? amount : null
}

export function verifyCofeeOrder(payload: unknown, expected: CofeeOrderIdentity, providerOrderId?: string): CofeeVerifiedOrder {
  if (!payload || typeof payload !== 'object') throw new Error('Invalid Cofee response.')
  const envelope = payload as Record<string, unknown>
  if (envelope.status !== 'SUCCESS' || !envelope.data || typeof envelope.data !== 'object') throw new Error('Invalid Cofee response.')
  const data = envelope.data as Record<string, unknown>
  if (data.merchant_order_id !== expected.id || data.branch_id !== expected.branchId || data.currency !== 'INR'
    || paise(data.amount) !== expected.amountPaise || typeof data.order_id !== 'string' || !data.order_id
    || (providerOrderId && data.order_id !== providerOrderId)) throw new Error('Cofee order correlation failed.')
  if (data.is_partial_payment_enabled === true || data.payment_status === 'partially-paid') throw new Error('Partial payments are unsupported.')
  if (data.order_status === 'processing') return { providerOrderId: data.order_id, paidAt: null }
  if (data.order_status !== 'success' || (data.payment_status !== undefined && data.payment_status !== 'success') || typeof data.paid_at !== 'string' || !/(?:Z|[+-]\d{2}:\d{2})$/i.test(data.paid_at)) throw new Error('Unrecognized Cofee payment state.')
  const paidAt = new Date(data.paid_at)
  if (!Number.isFinite(paidAt.getTime())) throw new Error('Invalid Cofee payment timestamp.')
  return { providerOrderId: data.order_id, paidAt }
}

type Operation = 'create' | 'lookup-by-id' | 'lookup-by-reference'
export class CofeeSandboxHttpError extends Error {
  constructor(readonly operation: Operation, readonly httpStatus: number) {
    super('Cofee request failed.')
  }
}

export function createCofeeSandboxClient(config: { apiKey: string; branchId: string }, fetcher: typeof fetch = fetch) {
  if (!config.apiKey.trim() || !config.branchId.trim()) throw new Error('Cofee sandbox configuration required.')
  async function request(operation: Operation, path: string, body?: unknown) {
    let response: Response
    try {
      response = await fetcher(BASE + path, {
        method: body ? 'POST' : 'GET', headers: { 'x-api-key': config.apiKey, 'content-type': 'application/json' },
        redirect: 'error', signal: AbortSignal.timeout(15000), ...(body ? { body: JSON.stringify(body) } : {}),
      })
    } catch {
      warn('Cofee sandbox request failed', { operation, reason: 'transport' })
      throw new Error('Cofee request failed.')
    }
    if (!response.ok) {
      warn('Cofee sandbox request failed', { operation, reason: 'http', httpStatus: response.status })
      throw new CofeeSandboxHttpError(operation, response.status)
    }
    try { return await response.json() as unknown }
    catch {
      warn('Cofee sandbox request failed', { operation, reason: 'invalid-json' })
      throw new Error('Invalid Cofee response.')
    }
  }
  function verify(operation: Operation, payload: unknown, order: CofeeOrderIdentity, providerOrderId?: string) {
    try { return verifyCofeeOrder(payload, order, providerOrderId) }
    catch (error) {
      // Never log response bodies, customer details, API credentials, or provider references.
      // Only the adapter's own fixed validation messages may appear in logs.
      const known = ['Invalid Cofee response.', 'Cofee order correlation failed.', 'Partial payments are unsupported.', 'Unrecognized Cofee payment state.', 'Invalid Cofee payment timestamp.']
      const reason = error instanceof Error && known.includes(error.message) ? error.message : 'Response validation failed.'
      warn('Cofee sandbox response rejected', { operation, reason })
      throw error
    }
  }
  function check(order: CofeeOrderIdentity) {
    if (order.branchId !== config.branchId || !Number.isSafeInteger(order.amountPaise) || order.amountPaise <= 0) throw new Error('Invalid sandbox order configuration.')
  }
  return {
    async create(order: CofeeOrderIdentity, customer: CofeeCustomer) {
      check(order)
      return verify('create', await request('create', '/v2/payment-order', {
        amount: order.amountPaise / 100, currency: 'INR', branch_id: config.branchId,
        merchant_order_id: order.id, customer_details: customer, order_purpose: 'Tarang registration fees',
        notify_customer: false, send_receipt_to_customer: false,
      }), order)
    },
    async lookup(order: CofeeOrderIdentity, providerOrderId?: string) {
      check(order)
      const path = providerOrderId ? '/v1/payment-order/' + encodeURIComponent(providerOrderId) : '/v1/payment-order/by-reference/' + encodeURIComponent(order.id)
      const operation = providerOrderId ? 'lookup-by-id' : 'lookup-by-reference'
      return verify(operation, await request(operation, path), order, providerOrderId)
    },
  }
}
export type CofeeSandboxClient = ReturnType<typeof createCofeeSandboxClient>
