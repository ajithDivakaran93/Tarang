import { EDITION_STATUSES, type EditionStatus } from '../types/edition'

const NEXT_STATUS = new Map<EditionStatus, EditionStatus>(
  EDITION_STATUSES.slice(0, -1).map((status, index) => [status, EDITION_STATUSES[index + 1]]),
)

export function getNextEditionStatus(status: EditionStatus) {
  return NEXT_STATUS.get(status) ?? null
}

export function isAllowedEditionTransition(current: EditionStatus, next: EditionStatus) {
  return getNextEditionStatus(current) === next
}

export function assertAllowedEditionTransition(current: EditionStatus, next: EditionStatus) {
  if (!isAllowedEditionTransition(current, next)) {
    throw new Error(`Edition status cannot move from ${current} to ${next}.`)
  }
}
