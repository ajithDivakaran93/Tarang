import { describe, expect, it } from 'vitest'
import type { EventRegistrationContract } from '../../src/features/registrations/types/eventRegistration'
import { buildParticipantCheckoutQuote, parseParticipantCheckoutInput } from '../src/participantCheckout'

const now = new Date('2026-12-08T00:00:00Z')
function entry(overrides: Partial<EventRegistrationContract> = {}): EventRegistrationContract {
  return {
    id: 'registration-a', editionId: 'edition-a', eventId: 'event-a', eventCodeSnapshot: 'solo-song', eventNameSnapshot: 'Solo Song',
    type: 'INDIVIDUAL', participantIds: ['user-a'], participantTarangIds: ['TRG-1'], confirmedParticipantIds: ['user-a'], pendingParticipantIds: [],
    initiatorUserId: 'user-a', companyId: 'company-a', companyNameSnapshot: 'Company A', origin: 'PARTICIPANT',
    paymentResponsibility: { type: 'PARTICIPANT', userId: 'user-a', companyId: null, batchId: null }, paymentOrderId: null,
    amountPaise: 25000, currency: 'INR', status: 'PENDING_PAYMENT', paymentStatus: 'PENDING', idempotencyKey: 'key-1234567890',
    expiresAt: new Date(now.getTime() + 60000), cancelledAt: null, cancelledByUid: null, ...overrides,
  }
}

describe('participant checkout preparation', () => {
  it('uses authoritative fees, earliest expiry and stable quote identity independent of selection order', () => {
    const a = entry(); const b = entry({ id: 'registration-b', amountPaise: 50000, expiresAt: new Date(now.getTime() + 30000) })
    const quote = buildParticipantCheckoutQuote([a, b], 'edition-a', 'user-a', now)
    expect(quote.amountPaise).toBe(75000)
    expect(quote.expiresAt).toBe(b.expiresAt?.toISOString())
    expect(quote.paymentEnabled).toBe(false)
    expect(quote.paymentOrderId).toBeNull()
    expect(buildParticipantCheckoutQuote([b, a], 'edition-a', 'user-a', now).quoteId).toBe(quote.quoteId)
  })
  it('quotes a coordinator-only group reservation with no advance member verification', () => {
    const group = entry({ type: 'GROUP', amountPaise: 200, participantIds: ['user-a'], confirmedParticipantIds: ['user-a'], pendingParticipantIds: [] })
    const quote = buildParticipantCheckoutQuote([group], 'edition-a', 'user-a', now)
    expect(quote.amountPaise).toBe(200)
    expect(quote.items).toHaveLength(1)
    expect(quote.paymentEnabled).toBe(false)
  })
  it('rejects unauthorized or company-funded entries', () => {
    for (const item of [entry({ editionId: 'edition-b' }), entry({ initiatorUserId: 'other' }), entry({ origin: 'COMPANY' }), entry({ paymentResponsibility: { type: 'PARTICIPANT', userId: 'other', companyId: null, batchId: null } })]) {
      expect(() => buildParticipantCheckoutQuote([item], 'edition-a', 'user-a', now)).toThrow()
    }
  })
  it('rejects expired, free, terminal, ordered and consent-pending entries', () => {
    for (const item of [entry({ expiresAt: now }), entry({ amountPaise: 0 }), entry({ status: 'CONFIRMED' }), entry({ paymentOrderId: 'order-a' }), entry({ pendingParticipantIds: ['other'] })]) {
      expect(() => buildParticipantCheckoutQuote([item], 'edition-a', 'user-a', now)).toThrow()
    }
  })
  it('rejects duplicate selections, oversized requests and client supplied amounts', () => {
    expect(() => parseParticipantCheckoutInput({ editionId: 'edition-a', registrationIds: ['a', 'a'] })).toThrow()
    expect(() => parseParticipantCheckoutInput({ editionId: 'edition-a', registrationIds: Array.from({ length: 51 }, (_, index) => String(index)) })).toThrow()
    expect(() => parseParticipantCheckoutInput({ editionId: 'edition-a', registrationIds: ['a'], amountPaise: 1 })).toThrow()
    expect(() => buildParticipantCheckoutQuote([entry(), entry()], 'edition-a', 'user-a', now)).toThrow()
  })
})
