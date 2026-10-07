import { StatusBadge } from '@/shared/ui/StatusBadge'
import type { EditionStatus } from '../types/edition'
import { formatEditionStatus } from './editionStatusPresentation'

const toneByStatus: Record<EditionStatus, 'neutral' | 'info' | 'warning' | 'success'> = {
  DRAFT: 'neutral',
  CONFIGURATION: 'info',
  REGISTRATION_OPEN: 'success',
  REGISTRATION_CLOSED: 'warning',
  LIVE: 'success',
  RESULT_FINALIZATION: 'warning',
  COMPLETED: 'info',
  ARCHIVED: 'neutral',
}

export function EditionStatusBadge({ status }: { status: EditionStatus }) {
  return <StatusBadge tone={toneByStatus[status]}>{formatEditionStatus(status)}</StatusBadge>
}
