import type { EditionStatus } from '../types/edition'

export function formatEditionStatus(status: EditionStatus) {
  return status.split('_').map((word) => word[0] + word.slice(1).toLowerCase()).join(' ')
}
