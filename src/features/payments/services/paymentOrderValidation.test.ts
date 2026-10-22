import { describe, expect, it } from 'vitest'
import type { PaymentOrderContract } from '../types/paymentOrder'
import { canApplySuccessfulSettlement, validatePaymentOrderContract } from './paymentOrderValidation'

const now = new Date('2027-01-01T00:00:00.000Z')
const order: PaymentOrderContract = { id: 'order-a', editionId: 'edition-a', subject: { type: 'COMPANY_BATCH', editionId: 'edition-a', registrationId: null, userId: null, companyId: 'company-a', batchId: 'batch-a' }, amountPaise: 10000, currency: 'INR', status: 'PENDING', provider: 'TBD', providerOrderId: 'provider-order-a', providerPaymentId: null, idempotencyKey: 'payment-request-001', expiresAt: new Date('2027-01-01T01:00:00.000Z'), paidAt: null, failedAt: null, refundedAt: null, createdAt: now, updatedAt: now }

describe('payment order contract', () => {
  it('supports a company batch subject with trusted INR amount', () => expect(validatePaymentOrderContract(order)).toEqual([]))
  it('rejects delayed success after expiry or a terminal state', () => { expect(canApplySuccessfulSettlement(order, now)).toBe(true); expect(canApplySuccessfulSettlement({ ...order, status: 'EXPIRED' }, now)).toBe(false); expect(canApplySuccessfulSettlement(order, new Date('2027-01-02T00:00:00.000Z'))).toBe(false) })
})
