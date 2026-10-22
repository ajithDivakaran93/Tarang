export const PAYMENT_ORDER_STATUSES = ['CREATED', 'PENDING', 'PAID', 'FAILED', 'EXPIRED', 'REFUND_PENDING', 'REFUNDED'] as const
export type PaymentOrderStatus = (typeof PAYMENT_ORDER_STATUSES)[number]

export type PaymentOrderSubject =
  | { type: 'PARTICIPANT_REGISTRATION'; editionId: string; registrationId: string; userId: string; companyId: null; batchId: null }
  | { type: 'COMPANY_BATCH'; editionId: string; registrationId: null; userId: null; companyId: string; batchId: string }

/** Backend-owned contract reserved for a reviewed gateway integration. */
export interface PaymentOrderContract {
  id: string
  editionId: string
  subject: PaymentOrderSubject
  amountPaise: number
  currency: 'INR'
  status: PaymentOrderStatus
  provider: string
  providerOrderId: string | null
  providerPaymentId: string | null
  idempotencyKey: string
  expiresAt: Date
  paidAt: Date | null
  failedAt: Date | null
  refundedAt: Date | null
  createdAt: Date
  updatedAt: Date
}
