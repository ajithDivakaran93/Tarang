import type { Edition } from '@/features/editions/types/edition'
import type { FestivalEvent } from '../types/event'

export function formatEventDateRange(start: Date | null, end: Date | null) {
  if (!start && !end) return 'Schedule to be announced'
  const format = (value: Date) => new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(value)
  if (start && end) return `${format(start)} – ${format(end)}`
  return start ? `From ${format(start)}` : `Until ${format(end as Date)}`
}

export function canEnterEventRegistration(edition: Edition, event: FestivalEvent, now = new Date()) {
  return (edition.isPublic || edition.isTest === true)
    && edition.status === 'REGISTRATION_OPEN'
    && event.status === 'PUBLISHED'
    && event.editionId === edition.id
    && (!edition.registrationOpenAt || now >= edition.registrationOpenAt)
    && (!edition.registrationCloseAt || now <= edition.registrationCloseAt)
    && (!event.registrationOpenAt || now >= event.registrationOpenAt)
    && (!event.registrationCloseAt || now <= event.registrationCloseAt)
}

export function eventRegistrationMessage(edition: Edition, event: FestivalEvent, now = new Date()) {
  if (canEnterEventRegistration(edition, event, now)) return 'Registration available'
  if (edition.status !== 'REGISTRATION_OPEN') return 'Edition registration is not open'
  if ((edition.registrationOpenAt && now < edition.registrationOpenAt) || (event.registrationOpenAt && now < event.registrationOpenAt)) return 'Event registration opens soon'
  if ((edition.registrationCloseAt && now > edition.registrationCloseAt) || (event.registrationCloseAt && now > event.registrationCloseAt)) return 'Event registration has closed'
  return 'Registration unavailable'
}
