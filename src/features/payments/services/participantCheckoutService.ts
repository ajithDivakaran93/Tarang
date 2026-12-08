import { httpsCallable } from 'firebase/functions'
import { functions } from '@/lib/firebase'

export interface ParticipantCheckoutQuote {
  editionId: string
  items: { registrationId: string; eventId: string; eventName: string; amountPaise: number }[]
  amountPaise: number
  currency: 'INR'
  expiresAt: string
  quoteId: string
  paymentOrderId: null
  paymentEnabled: false
}

export async function prepareParticipantCheckout(editionId: string, registrationIds: string[]) {
  const call = httpsCallable<{ editionId: string; registrationIds: string[] }, ParticipantCheckoutQuote>(functions, 'prepareParticipantCheckout')
  const { data } = await call({ editionId, registrationIds })
  if (data.editionId !== editionId || data.currency !== 'INR' || data.paymentEnabled !== false || data.paymentOrderId !== null
    || !Array.isArray(data.items) || data.items.length !== registrationIds.length
    || new Set(data.items.map((item) => item.registrationId)).size !== registrationIds.length
    || !data.items.every((item) => registrationIds.includes(item.registrationId) && Number.isSafeInteger(item.amountPaise) && item.amountPaise > 0)
    || !Number.isSafeInteger(data.amountPaise) || data.items.reduce((sum, item) => sum + item.amountPaise, 0) !== data.amountPaise
    || !Number.isFinite(Date.parse(data.expiresAt)) || Date.parse(data.expiresAt) <= Date.now()) {
    throw new Error('Checkout quote is invalid or expired.')
  }
  return data
}
