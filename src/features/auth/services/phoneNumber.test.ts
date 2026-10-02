import { describe, expect, it } from 'vitest'
import { normalizeIndianPhoneNumber, validateOtp } from './phoneNumber'

describe('normalizeIndianPhoneNumber', () => {
  it.each([
    ['9876543210', '+919876543210'],
    ['98765 43210', '+919876543210'],
    ['+91 98765-43210', '+919876543210'],
    ['919876543210', '+919876543210'],
  ])('normalizes %s to E.164', (input, expected) => {
    expect(normalizeIndianPhoneNumber(input)).toBe(expected)
  })

  it.each(['', '12345', '5876543210', '+441234567890', '98765432101'])('rejects invalid input %s', (input) => {
    expect(() => normalizeIndianPhoneNumber(input)).toThrow('valid 10-digit Indian mobile')
  })
})

describe('validateOtp', () => {
  it('accepts a six-digit code', () => expect(validateOtp(' 123456 ')).toBe('123456'))
  it.each(['12345', '1234567', 'abcdef'])('rejects %s', (code) => {
    expect(() => validateOtp(code)).toThrow('6-digit')
  })
})
