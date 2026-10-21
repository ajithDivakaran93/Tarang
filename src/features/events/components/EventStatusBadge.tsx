import { StatusBadge } from '@/shared/ui/StatusBadge'
import type { EventStatus } from '../types/event'

export function EventStatusBadge({ status }: { status: EventStatus }) {
  return <StatusBadge tone={status === 'PUBLISHED' ? 'success' : 'neutral'}>{status === 'PUBLISHED' ? 'Published' : 'Draft'}</StatusBadge>
}
