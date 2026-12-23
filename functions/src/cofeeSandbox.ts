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

export function createCofeeSandboxClient(config: { apiKey: string; branchId: string }, fetcher: typeof fetch = fetch) {
  if (!config.apiKey.trim() || !config.branchId.trim()) throw new Error('Cofee sandbox configuration required.')
  async function request(path: string, body?: unknown) {
    const response = await fetcher(BASE + path, {
      method: body ? 'POST' : 'GET', headers: { 'x-api-key': config.apiKey, 'content-type': 'application/json' },
      redirect: 'error', signal: AbortSignal.timeout(15000), ...(body ? { body: JSON.stringify(body) } : {}),
    })
    if (!response.ok) throw new Error('Cofee request failed.')
    return response.json() as Promise<unknown>
  }
  function check(order: CofeeOrderIdentity) {
    if (order.branchId !== config.branchId || !Number.isSafeInteger(order.amountPaise) || order.amountPaise <= 0) throw new Error('Invalid sandbox order configuration.')
  }
  return {
    async create(order: CofeeOrderIdentity, customer: CofeeCustomer) {
      check(order)
      return verifyCofeeOrder(await request('/v2/payment-order', {
        amount: order.amountPaise / 100, currency: 'INR', branch_id: config.branchId,
        merchant_order_id: order.id, customer_details: customer, order_purpose: 'Tarang registration fees',
        notify_customer: false, send_receipt_to_customer: false,
      }), order)
    },
    async lookup(order: CofeeOrderIdentity, providerOrderId?: string) {
      check(order)
      const path = providerOrderId ? '/v1/payment-order/' + encodeURIComponent(providerOrderId) : '/v1/payment-order/by-reference/' + encodeURIComponent(order.id)
      return verifyCofeeOrder(await request(path), order, providerOrderId)
    },
  }
}
export type CofeeSandboxClient = ReturnType<typeof createCofeeSandboxClient>
