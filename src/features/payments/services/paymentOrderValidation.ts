import { PAYMENT_ORDER_STATUSES, type PaymentOrderContract } from '../types/paymentOrder'

export function validatePaymentOrderContract(order: PaymentOrderContract) {
  const errors: string[] = []
  if (!order.id || !order.editionId || order.subject.editionId !== order.editionId) errors.push('Payment order identity is invalid.')
  if (!Number.isSafeInteger(order.amountPaise) || order.amountPaise <= 0 || order.currency !== 'INR') errors.push('Payment order amount is invalid.')
  if (!PAYMENT_ORDER_STATUSES.includes(order.status)) errors.push('Payment order status is invalid.')
  if (!order.provider.trim()) errors.push('Payment provider is required.')
  if (order.subject.type === 'PARTICIPANT_REGISTRATION' && (!order.subject.registrationId || !order.subject.userId)) errors.push('Participant payment subject is invalid.')
  if (order.subject.type === 'COMPANY_BATCH' && (!order.subject.companyId || !order.subject.batchId)) errors.push('Company payment subject is invalid.')
  return errors
}

export function canApplySuccessfulSettlement(order: PaymentOrderContract, now: Date) {
  return (order.status === 'CREATED' || order.status === 'PENDING') && order.expiresAt > now && order.providerOrderId !== null
}
