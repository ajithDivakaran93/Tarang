import { describe, expect, it } from 'vitest'
import { filterExplorerEvents, explorerSoloCount, eventFeeLabel } from './eventExplorer'
import type { FestivalEvent } from '../types/event'
import type { EventRegistration } from '@/features/registrations/types/eventRegistration'

describe('event explorer', () => {
  const events = [{ name: 'Solo Song', code: 'song', description: '', category: 'Music', type: 'INDIVIDUAL' }, { name: 'Group Dance', code: 'dance', description: '', category: 'Dance', type: 'GROUP' }] as FestivalEvent[]
  it('combines case-insensitive search, category and entry type', () => {
    expect(filterExplorerEvents(events, ' SONG ', 'Music', 'INDIVIDUAL')).toEqual([events[0]])
    expect(filterExplorerEvents(events, 'song', 'ALL', 'GROUP')).toEqual([])
    expect(filterExplorerEvents(events, '', 'ALL', 'ALL')).toEqual(events)
  })
  it('counts active solo entries only', () => {
    const entries = [{ type: 'INDIVIDUAL', status: 'PENDING_PAYMENT' }, { type: 'INDIVIDUAL', status: 'EXPIRED' }, { type: 'GROUP', status: 'CONFIRMED' }, { type: 'INDIVIDUAL', status: 'PENDING_MEMBER_CONFIRMATION' }] as EventRegistration[]
    expect(explorerSoloCount(entries)).toBe(2)
    expect(eventFeeLabel(0)).toBe('Free')
    expect(eventFeeLabel(100)).toBe('₹1')
  })
})
