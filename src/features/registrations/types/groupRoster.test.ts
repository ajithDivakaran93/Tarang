import { describe, expect, it } from 'vitest'
import { normalizeGroupRoster } from './groupRoster'
const member = { name: 'Example Member', employeeNumber: 'E001', mobile: '9876543210' }
describe('coordinator group roster', () => {
  it('allows registration without additional members', () => expect(normalizeGroupRoster([])).toEqual([]))
  it('normalizes member identity and phone', () => expect(normalizeGroupRoster([{ ...member, name: ' Example Member ', employeeNumber: ' e001 ', mobile: '+91 98765 43210' }])).toEqual([member]))
  it('rejects missing fields and invalid mobile numbers', () => {
    expect(() => normalizeGroupRoster([{ ...member, name: '' }])).toThrow()
    expect(() => normalizeGroupRoster([{ ...member, employeeNumber: '' }])).toThrow()
    expect(() => normalizeGroupRoster([{ ...member, mobile: '123' }])).toThrow()
  })
  it('rejects duplicate employee numbers or mobile numbers', () => {
    expect(() => normalizeGroupRoster([member, { ...member, mobile: '9876543211' }])).toThrow()
    expect(() => normalizeGroupRoster([member, { ...member, employeeNumber: 'E002' }])).toThrow()
  })
  it('rejects oversized and unexpected payloads', () => {
    expect(() => normalizeGroupRoster(Array(50).fill(member))).toThrow()
    expect(() => normalizeGroupRoster([{ ...member, uid: 'unexpected' }])).toThrow()
  })
})
