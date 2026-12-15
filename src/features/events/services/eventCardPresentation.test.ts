import { describe, expect, it } from 'vitest'
import { eventDiscipline, disciplineMotif, participationLabel } from './eventCardPresentation'

describe('editorial event cards', () => {
  it('removes redundant trailing entry type without changing the stored category', () => {
    expect(eventDiscipline('Music – Solo')).toBe('Music')
    expect(eventDiscipline('Dance - Group')).toBe('Dance')
    expect(eventDiscipline('Drawing')).toBe('Drawing')
    expect(eventDiscipline('Solo Expressions')).toBe('Solo Expressions')
  })
  it('chooses lightweight discipline illustrations and a generic fallback', () => {
    expect(disciplineMotif('Music – Solo')).toBe('music')
    expect(disciplineMotif('Dance - Group')).toBe('dance')
    expect(disciplineMotif('Drawing')).toBe('art')
    expect(disciplineMotif('Other')).toBe('festival')
  })
  it('presents solo and finite or unlimited group requirements once', () => {
    expect(participationLabel({ type: 'INDIVIDUAL', minParticipants: 1, maxParticipants: 1 })).toBe('Solo')
    expect(participationLabel({ type: 'GROUP', minParticipants: 2, maxParticipants: 5 })).toBe('Group · 2–5 participants')
    expect(participationLabel({ type: 'GROUP', minParticipants: 3, maxParticipants: null })).toBe('Group · 3+ participants')
    expect(participationLabel({ type: 'GROUP', minParticipants: 3, maxParticipants: 3 })).toBe('Group · 3 participants')
  })
})
