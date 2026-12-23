import { describe, expect, it } from 'vitest'
import { buildRegistrationCart } from './registrationCart'
import type { EventRegistration } from '../types/eventRegistration'

const now = new Date('2026-12-08T00:00:00Z')
function entry(overrides: Partial<EventRegistration> = {}): EventRegistration {
  return {
    id: 'entry-a', editionId: 'edition-a', eventId: 'event-a', eventCodeSnapshot: 'solo-song',
    eventNameSnapshot: 'Solo Song', type: 'INDIVIDUAL', participantIds: ['user-a'],
    participantTarangIds: ['TRG-1'], confirmedParticipantIds: ['user-a'], pendingParticipantIds: [],
    initiatorUserId: 'user-a', companyId: 'company-a', companyNameSnapshot: 'Company A',
    origin: 'PARTICIPANT', paymentResponsibility: { type: 'PARTICIPANT', userId: 'user-a', companyId: null, batchId: null },
    paymentOrderId: null, amountPaise: 25000, currency: 'INR', status: 'PENDING_PAYMENT',
    paymentStatus: 'PENDING', idempotencyKey: 'key-1234567890',
    expiresAt: new Date(now.getTime() + 60_000), cancelledAt: null, cancelledByUid: null,
    createdAt: now, updatedAt: now, ...overrides,
  }
}

describe('participant registration cart', () => {
  it('totals active solo and group reservations in integer paise', () => {
    const items = [entry(), entry({ id: 'entry-b', type: 'GROUP', amountPaise: 50000 })]
    expect(buildRegistrationCart(items, 'edition-a', 'user-a', now)).toEqual({ entries: items, totalAmountPaise: 75000 })
  })
  it('removes withdrawn fees and counts without requiring group roster verification', () => {
    const group = entry({ id: 'group', type: 'GROUP', amountPaise: 200 })
    const solo = entry()
    expect(buildRegistrationCart([group, solo], 'edition-a', 'user-a', now).totalAmountPaise).toBe(25200)
    expect(buildRegistrationCart([group, { ...solo, status: 'CANCELLED' }], 'edition-a', 'user-a', now)).toEqual({ entries: [group], totalAmountPaise: 200 })
  })
  it('excludes expired, terminal, free, assigned-order and consent-pending entries', () => {
    const items = [
      entry({ expiresAt: now }), entry({ expiresAt: null }), entry({ status: 'CONFIRMED' }),
      entry({ status: 'CANCELLED' }), entry({ status: 'EXPIRED' }), entry({ status: 'PENDING_MEMBER_CONFIRMATION' }),
      entry({ amountPaise: 0 }), entry({ paymentOrderId: 'order-a' }), entry({ paymentStatus: 'PAID' }),
      entry({ amountPaise: -1 }), entry({ amountPaise: 1.5 }),
    ]
    expect(buildRegistrationCart(items, 'edition-a', 'user-a', now)).toEqual({ entries: [], totalAmountPaise: 0 })
  })
  it('includes linked orders in fee summaries but never in new checkout selections', () => {
    const linked = entry({ paymentOrderId: 'a'.repeat(64) })
    expect(buildRegistrationCart([linked], 'edition-a', 'user-a', now).entries).toEqual([])
    expect(buildRegistrationCart([linked], 'edition-a', 'user-a', now, true).totalAmountPaise).toBe(25000)
  })
  it('excludes other editions, other payers and HR-funded entries', () => {
    const items = [
      entry({ editionId: 'edition-b' }),
      entry({ paymentResponsibility: { type: 'PARTICIPANT', userId: 'user-b', companyId: null, batchId: null } }),
      entry({ origin: 'COMPANY', paymentResponsibility: { type: 'COMPANY', userId: null, companyId: 'company-a', batchId: 'batch-a' } }),
    ]
    expect(buildRegistrationCart(items, 'edition-a', 'user-a', now)).toEqual({ entries: [], totalAmountPaise: 0 })
  })
})
