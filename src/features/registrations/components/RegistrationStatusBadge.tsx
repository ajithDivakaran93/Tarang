import { StatusBadge } from '@/shared/ui/StatusBadge'
import type { EventRegistrationStatus } from '../types/eventRegistration'

const labels: Record<EventRegistrationStatus, string> = {
  PENDING_MEMBER_CONFIRMATION: 'Awaiting members', PENDING_PAYMENT: 'Payment pending', CONFIRMED: 'Confirmed',
  CANCELLED: 'Cancelled', DECLINED: 'Declined', EXPIRED: 'Expired',
}

export function RegistrationStatusBadge({ status }: { status: EventRegistrationStatus }) {
  const tone = status === 'CONFIRMED' ? 'success' : status === 'CANCELLED' || status === 'DECLINED' || status === 'EXPIRED' ? 'neutral' : 'warning'
  return <StatusBadge tone={tone}>{labels[status]}</StatusBadge>
}
