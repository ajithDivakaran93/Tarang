import type { FestivalEvent } from '../types/event'
import type { EventRegistration } from '@/features/registrations/types/eventRegistration'

export function filterExplorerEvents(events: readonly FestivalEvent[], search: string, category: string, type: string) {
  const term = search.trim().toLocaleLowerCase()
  return events.filter((event) => (category === 'ALL' || category === event.category)
    && (type === 'ALL' || type === event.type)
    && (!term || [event.name, event.category, event.description, event.code].some((value) => value.toLocaleLowerCase().includes(term))))
}

export function isActiveExplorerEntry(entry: EventRegistration) {
  return ['PENDING_MEMBER_CONFIRMATION', 'PENDING_PAYMENT', 'CONFIRMED'].includes(entry.status)
}

export function explorerSoloCount(entries: readonly EventRegistration[]) {
  return entries.filter((entry) => entry.type === 'INDIVIDUAL' && isActiveExplorerEntry(entry)).length
}

export const eventFeeLabel = (paise: number) => paise === 0 ? 'Free' : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(paise / 100)
