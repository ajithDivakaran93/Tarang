import { isVisibleRegistration } from '@/features/registrations/services/registrationVisibility'
import type { EventRegistration } from '@/features/registrations/types/eventRegistration'
import type { FestivalEvent } from '@/features/events/types/event'
import { buildRegistrationCart } from '@/features/registrations/services/registrationCart'

export function buildParticipantDashboard(entries: EventRegistration[], events: FestivalEvent[], editionId: string, uid: string, now: Date) {
  const own = entries.filter(entry => isVisibleRegistration(entry) && entry.editionId === editionId && entry.participantIds.includes(uid))
  const active = own.filter(entry => ['PENDING_MEMBER_CONFIRMATION','PENDING_PAYMENT','CONFIRMED'].includes(entry.status))
  const payable = buildRegistrationCart(own, editionId, uid, now, true)
  const invitations = active.filter(entry => entry.status === 'PENDING_MEMBER_CONFIRMATION' && entry.pendingParticipantIds.includes(uid) && (!entry.expiresAt || entry.expiresAt > now))
  const confirmed = active.filter(entry => entry.status === 'CONFIRMED')
  const registeredEvents = new Set(confirmed.map(entry => entry.eventId))
  const upcoming = events.filter(event => event.editionId === editionId && registeredEvents.has(event.id) && event.startsAt && event.startsAt >= now).sort((a,b) => a.startsAt!.getTime() - b.startsAt!.getTime())
  const deadlines = payable.entries.map(entry => entry.expiresAt!).sort((a,b) => a.getTime()-b.getTime())
  return { active, solo:active.filter(entry=>entry.type==='INDIVIDUAL').length, groups:active.filter(entry=>entry.type==='GROUP').length, confirmed, payable, invitations, upcoming, earliestDeadline:deadlines[0] ?? null }
}
