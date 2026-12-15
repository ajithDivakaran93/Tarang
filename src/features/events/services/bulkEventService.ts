import { httpsCallable } from 'firebase/functions'
import { functions } from '@/lib/firebase/client'
import type { FestivalEventInput } from '../types/event'

export type EventImportMode = 'CREATE' | 'UPDATE' | 'UPSERT'
export type EventImportResult = { index: number; status: 'READY' | 'UPDATE_READY' | 'UPDATED' | 'SKIPPED' | 'UNCHANGED' | 'CREATED' | 'EXISTS' | 'DUPLICATE' | 'FAILED'; message: string; version?: string; changes?: { field: string; before: string; after: string }[] }
export type EventPublishResult = { eventId: string; status: 'PUBLISHED' | 'FAILED'; message: string }

function wire(input: FestivalEventInput) {
  return { ...input, registrationOpenAt: input.registrationOpenAt?.toISOString() ?? null, registrationCloseAt: input.registrationCloseAt?.toISOString() ?? null, startsAt: input.startsAt?.toISOString() ?? null, endsAt: input.endsAt?.toISOString() ?? null }
}

export async function bulkEvents(editionId: string, rows: FestivalEventInput[], preview: boolean, mode: EventImportMode, expected: string[] = []) {
  const call = httpsCallable<{ editionId: string; rows: ReturnType<typeof wire>[]; mode: EventImportMode; expected: string[] }, { results: EventImportResult[] }>(functions, preview ? 'previewBulkEvents' : 'importBulkEvents', { timeout: 125000 })
  const { data } = await call({ editionId, rows: rows.map(wire), mode, expected })
  if (data.results.length !== rows.length || new Set(data.results.map((item) => item.index)).size !== rows.length || data.results.some((item) => !Number.isInteger(item.index) || item.index < 0 || item.index >= rows.length)) throw new Error('Invalid server response.')
  return data.results
}

export async function bulkPublishEvents(editionId: string, eventIds: string[]) {
  const call = httpsCallable<{ editionId: string; eventIds: string[] }, { results: EventPublishResult[] }>(functions, 'publishBulkEvents', { timeout: 125000 })
  const { data } = await call({ editionId, eventIds })
  if (data.results.length !== eventIds.length || new Set(data.results.map((item) => item.eventId)).size !== eventIds.length || data.results.some((item) => !eventIds.includes(item.eventId))) throw new Error('Invalid server response.')
  return data.results
}
