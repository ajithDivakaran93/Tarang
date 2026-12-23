import type { EventRegistration } from '../types/eventRegistration'

export function buildRegistrationCart(items: readonly EventRegistration[], editionId: string, userId: string, now: Date, includeLinkedOrders = false) {
  const entries = items.filter((item) =>
    item.editionId === editionId
    && item.origin === 'PARTICIPANT'
    && item.paymentResponsibility.type === 'PARTICIPANT'
    && item.paymentResponsibility.userId === userId
    && item.status === 'PENDING_PAYMENT'
    && item.paymentStatus === 'PENDING'
    && (includeLinkedOrders || item.paymentOrderId === null)
    && Number.isSafeInteger(item.amountPaise)
    && item.amountPaise > 0
    && item.currency === 'INR'
    && item.expiresAt !== null
    && item.expiresAt.getTime() > now.getTime(),
  )
  return { entries, totalAmountPaise: entries.reduce((sum, item) => sum + item.amountPaise, 0) }
}
