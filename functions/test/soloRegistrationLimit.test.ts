import { describe, expect, it } from 'vitest'
import { assertSoloLimit, countsTowardSoloLimit, reserveSoloSlots } from '../src/soloRegistrationLimit'
import type { Firestore, Transaction } from 'firebase-admin/firestore'

describe('edition solo limit', () => {
  it('allows five but rejects six, including combined HR additions', () => {
    expect(() => assertSoloLimit(4, 1)).not.toThrow()
    expect(() => assertSoloLimit(5, 1)).toThrow(/maximum of 5/)
    expect(() => assertSoloLimit(4, 2)).toThrow(/maximum of 5/)
    expect(() => assertSoloLimit(6, 1)).toThrow(/maximum of 5/)
  })
  it('counts active individual entries only', () => {
    for (const status of ['PENDING_MEMBER_CONFIRMATION', 'PENDING_PAYMENT', 'CONFIRMED'] as const) {
      expect(countsTowardSoloLimit({ type: 'INDIVIDUAL', status })).toBe(true)
      expect(countsTowardSoloLimit({ type: 'GROUP', status })).toBe(false)
    }
    for (const status of ['CANCELLED', 'DECLINED', 'EXPIRED'] as const) {
      expect(countsTowardSoloLimit({ type: 'INDIVIDUAL', status })).toBe(false)
    }
  })
  it('reads every lock and registration query before writing any lock', async () => {
    const operations: string[] = []
    const database = { doc: (path: string) => path, collection: () => ({ where: (_field: string, _op: string, uid: string) => 'query:' + uid }) } as unknown as Firestore
    const transaction = { get: async (ref: string) => { operations.push('read:' + ref); return { docs: [] } }, set: (ref: string) => { operations.push('write:' + ref) } } as unknown as Transaction
    await reserveSoloSlots(database, transaction, 'edition-a', new Map([['a', 5], ['b', 1]]))
    expect(operations.map((op) => op.split(':')[0])).toEqual(['read','read','read','read','write','write'])
  })
})
