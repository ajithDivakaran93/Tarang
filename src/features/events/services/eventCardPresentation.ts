import type { FestivalEvent } from '../types/event'

export function eventDiscipline(category: string) {
  return category.replace(/\s*[-–—]\s*(solo|group|individual)\s*$/i, '').trim() || category
}

export function disciplineMotif(category: string) {
  const name = eventDiscipline(category).toLowerCase()
  if (/music|song|instrument|vocal/.test(name)) return 'music'
  if (/dance|choreo/.test(name)) return 'dance'
  if (/drawing|paint|art|craft|design/.test(name)) return 'art'
  if (/liter|writ|poet|language|quiz|speech/.test(name)) return 'word'
  if (/film|video|photo/.test(name)) return 'film'
  if (/theatre|drama|acting|mimic|stage/.test(name)) return 'stage'
  return 'festival'
}

export const publicHighlightDisciplines = { dance: 'Dance', music: 'Music', art: 'Fine Arts' } as const
export function publicHighlightDiscipline(value: string | null): keyof typeof publicHighlightDisciplines | null {
  return value === 'dance' || value === 'music' || value === 'art' ? value : null
}

export function participationLabel(event: Pick<FestivalEvent, 'type' | 'minParticipants' | 'maxParticipants'>) {
  if (event.type === 'INDIVIDUAL') return 'Solo'
  if (event.maxParticipants === null) return `Group · ${event.minParticipants}+ participants`
  if (event.minParticipants === event.maxParticipants) return `Group · ${event.minParticipants} participants`
  return `Group · ${event.minParticipants}–${event.maxParticipants} participants`
}
