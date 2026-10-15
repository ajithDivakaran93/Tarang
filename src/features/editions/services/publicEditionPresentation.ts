import type { Edition, EditionStatus } from '../types/edition'

export type RegistrationAvailability = 'OPEN' | 'UPCOMING' | 'CLOSED'

const upcomingStatuses: EditionStatus[] = ['DRAFT', 'CONFIGURATION']

export function getRegistrationAvailability(status: EditionStatus): RegistrationAvailability {
  if (status === 'REGISTRATION_OPEN') return 'OPEN'
  if (upcomingStatuses.includes(status)) return 'UPCOMING'
  return 'CLOSED'
}

export function registrationStatusMessage(edition: Edition) {
  const availability = getRegistrationAvailability(edition.status)
  if (availability === 'OPEN') return 'Registration is open'
  if (availability === 'UPCOMING') return 'Registration is not open yet'
  if (edition.status === 'LIVE') return 'The festival is live; registration is closed'
  if (edition.status === 'REGISTRATION_CLOSED') return 'Registration is closed'
  if (edition.status === 'COMPLETED' || edition.status === 'ARCHIVED') return 'This edition has concluded'
  return 'Registration is unavailable'
}

function formatDate(date: Date) {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

export function formatDateRange(start: Date | null, end: Date | null) {
  if (!start && !end) return 'Dates to be announced'
  if (start && !end) return `From ${formatDate(start)}`
  if (!start && end) return `Until ${formatDate(end)}`
  if (start!.toDateString() === end!.toDateString()) return formatDate(start!)
  return `${formatDate(start!)} – ${formatDate(end!)}`
}

export function formatRegistrationWindow(edition: Edition) {
  if (!edition.registrationOpenAt && !edition.registrationCloseAt) {
    return 'Registration dates to be announced'
  }
  return formatDateRange(edition.registrationOpenAt, edition.registrationCloseAt)
}
