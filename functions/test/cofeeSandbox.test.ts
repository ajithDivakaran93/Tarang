import { describe, expect, it, vi } from 'vitest'
import { createCofeeSandboxClient, verifyCofeeOrder } from '../src/cofeeSandbox'
const order = { id: 'reference', branchId: 'test-branch', amountPaise: 301 }
const data = { order_id: 'gateway-id', merchant_order_id: order.id, branch_id: order.branchId, currency: 'INR', amount: '3.01', order_status: 'success', paid_at: '2026-12-23T10:00:00Z' }
const payload = { status: 'SUCCESS', data }
describe('Cofee sandbox server adapter', () => {
  it('distinguishes API success from payment success', () => {
    expect(verifyCofeeOrder(payload, order).paidAt).toEqual(new Date(data.paid_at))
    expect(verifyCofeeOrder({ ...payload, data: { ...data, order_status: 'processing' } }, order).paidAt).toBeNull()
  })
  it.each([{ amount: '3.011' }, { amount: 3.02 }, { currency: 'USD' }, { branch_id: 'other' }, { merchant_order_id: 'other' }, { order_status: 'partially-paid' }, { paid_at: 'invalid' }, { order_status: 'processing', is_partial_payment_enabled: true }])('rejects mismatched/unsupported evidence %j', change => {
    expect(() => verifyCofeeOrder({ ...payload, data: { ...data, ...change } }, order)).toThrow()
  })
  it('uses sandbox only, exact rupees, server header and reference lookup', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue({ ok: true, json: async () => payload } as Response)
    const client = createCofeeSandboxClient({ apiKey: 'fake-key', branchId: order.branchId }, fetcher)
    await client.create(order, { customer_reference_id: 'user', name: 'Tester', email: 'test@example.com', mobile: '+919876543210' })
    expect(fetcher.mock.calls[0][0]).toBe('https://partner-api.sandbox.cofee.life/v2/payment-order')
    expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body))).toMatchObject({ amount: 3.01, currency: 'INR', merchant_order_id: order.id })
    expect(fetcher.mock.calls[0][1]?.headers).toMatchObject({ 'x-api-key': 'fake-key' })
    await client.lookup(order)
    expect(fetcher.mock.calls[1][0]).toBe('https://partner-api.sandbox.cofee.life/v1/payment-order/by-reference/reference')
    await expect(client.lookup(order, 'wrong-id')).rejects.toThrow()
  })
})
