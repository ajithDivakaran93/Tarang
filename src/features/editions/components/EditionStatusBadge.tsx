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

export function EditionStatusBadge({ status, inverse = false }: { status: EditionStatus; inverse?: boolean }) {
  if (inverse) {
    return <span className="inline-flex min-h-7 items-center rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white">{formatEditionStatus(status)}</span>
  }
  return <StatusBadge tone={toneByStatus[status]}>{formatEditionStatus(status)}</StatusBadge>
}
