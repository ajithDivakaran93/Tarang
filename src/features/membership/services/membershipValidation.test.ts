import { describe, expect, it } from 'vitest'
import type {
  CompanyRequestContract,
  CompanyRequestStatus,
  EditionMembershipContract,
  ParticipantIdentityPolicyContract,
} from '../types/membership'
import {
  hasValidationErrors,
  isValidCompanyRequestTransition,
  normalizeRequestedCompanyName,
  validateCompanyRequest,
  validateEditionMembership,
  validateRequestedCompanyName,
  validateTarangIdPolicy,
} from './membershipValidation'

const membership = (overrides: Partial<EditionMembershipContract> = {}): EditionMembershipContract => ({
  editionId: 'edition-a',
  userId: 'user-a',
  tarangId: 'TRG26-00001',
  companyId: 'company-a',
  companyNameSnapshot: 'UST Global',
  ...overrides,
})

const companyRequest = (overrides: Partial<CompanyRequestContract> = {}): CompanyRequestContract => ({
  editionId: 'edition-a',
  userId: 'user-a',
  requestedName: 'Acme Technologies',
  normalizedRequestedName: 'acme technologies',
  status: 'PENDING',
  resolutionDecision: null,
  resolvedCompanyId: null,
  resolvedAt: null,
  resolvedByUid: null,
  ...overrides,
})

const policy = (overrides: Partial<ParticipantIdentityPolicyContract> = {}): ParticipantIdentityPolicyContract => ({
  editionId: 'edition-a',
  prefix: 'TRG26',
  sequencePadding: 5,
  startingSequence: 1,
  ...overrides,
})

describe('edition membership validation', () => {
  it('accepts the approved minimum membership contract', () => {
    expect(validateEditionMembership(membership())).toEqual({})
  })

  it('rejects empty required values and excessive text', () => {
    const errors = validateEditionMembership(membership({
      editionId: ' ',
      userId: '',
      tarangId: ' ',
      companyId: '',
      companyNameSnapshot: 'x'.repeat(121),
    }))
    expect(errors).toMatchObject({ editionId: expect.any(String), userId: expect.any(String), tarangId: expect.any(String), companyId: expect.any(String), companyNameSnapshot: expect.any(String) })
    expect(hasValidationErrors(errors)).toBe(true)
    expect(validateEditionMembership(membership({ tarangId: 'T'.repeat(81) }))).toHaveProperty('tarangId')
  })

  it('rejects malformed Firebase identifiers', () => {
    expect(validateEditionMembership(membership({ editionId: 'edition/a', userId: 'user a' }))).toMatchObject({
      editionId: expect.any(String),
      userId: expect.any(String),
    })
  })
})

describe('company request validation', () => {
  it('normalizes whitespace and casing consistently with Company Master', () => {
    expect(normalizeRequestedCompanyName('  UST   GLOBAL  ')).toBe('ust global')
  })

  it('validates requested-name boundaries independently for trusted callables', () => {
    expect(validateRequestedCompanyName('Acme Technologies')).toBeNull()
    expect(validateRequestedCompanyName('   ')).toEqual(expect.any(String))
    expect(validateRequestedCompanyName('x'.repeat(121))).toEqual(expect.any(String))
  })

  it('accepts a pending request with no resolution fields', () => {
    expect(validateCompanyRequest(companyRequest())).toEqual({})
  })

  it('rejects empty, excessive and incorrectly normalized names', () => {
    expect(validateCompanyRequest(companyRequest({ requestedName: ' ', normalizedRequestedName: '' }))).toMatchObject({
      requestedName: expect.any(String),
      normalizedRequestedName: expect.any(String),
    })
    expect(validateCompanyRequest(companyRequest({ requestedName: 'x'.repeat(121), normalizedRequestedName: 'x'.repeat(121) }))).toHaveProperty('requestedName')
    expect(validateCompanyRequest(companyRequest({ normalizedRequestedName: 'ACME TECHNOLOGIES' }))).toHaveProperty('normalizedRequestedName')
  })

  it('rejects an invalid runtime status', () => {
    const malformed = { ...companyRequest(), status: 'OPEN' as CompanyRequestStatus }
    expect(validateCompanyRequest(malformed)).toHaveProperty('status')
  })

  it('requires resolution details for approval', () => {
    expect(validateCompanyRequest(companyRequest({ status: 'APPROVED' }))).toMatchObject({
      resolvedAt: expect.any(String),
      resolvedByUid: expect.any(String),
      resolvedCompanyId: expect.any(String),
    })
    expect(validateCompanyRequest(companyRequest({
      status: 'APPROVED',
      resolutionDecision: 'APPROVE_EXISTING',
      resolvedAt: new Date(),
      resolvedByUid: 'admin-user',
      resolvedCompanyId: 'company-a',
    }))).toEqual({})
  })

  it('keeps pending requests free of resolution details', () => {
    expect(validateCompanyRequest(companyRequest({ resolvedAt: new Date(), resolvedByUid: 'admin-user' }))).toHaveProperty('resolution')
  })

  it('keeps rejected and withdrawn requests unassociated with a company', () => {
    for (const status of ['REJECTED', 'WITHDRAWN'] as const) {
      const resolutionDecision = status === 'REJECTED' ? 'REJECT' : 'WITHDRAW'
      expect(validateCompanyRequest(companyRequest({ status, resolutionDecision, resolvedAt: new Date(), resolvedByUid: 'actor-user' }))).toEqual({})
      expect(validateCompanyRequest(companyRequest({ status, resolutionDecision, resolvedAt: new Date(), resolvedByUid: 'actor-user', resolvedCompanyId: 'company-a' }))).toHaveProperty('resolvedCompanyId')
    }
  })

  it('allows only approved terminal transitions from pending', () => {
    expect(isValidCompanyRequestTransition('PENDING', 'APPROVED')).toBe(true)
    expect(isValidCompanyRequestTransition('PENDING', 'REJECTED')).toBe(true)
    expect(isValidCompanyRequestTransition('PENDING', 'WITHDRAWN')).toBe(true)
    expect(isValidCompanyRequestTransition('PENDING', 'PENDING')).toBe(false)
    expect(isValidCompanyRequestTransition('APPROVED', 'REJECTED')).toBe(false)
  })
})

describe('Tarang ID policy validation', () => {
  it('accepts the approved configurable prefix and sequence contract', () => {
    expect(validateTarangIdPolicy(policy())).toEqual({})
  })

  it.each(['', 't', 'trg26', 'TRG 26', 'TRG-26', 'TRG_26'])('rejects invalid prefix %s', (prefix) => {
    expect(validateTarangIdPolicy(policy({ prefix }))).toHaveProperty('prefix')
  })

  it('rejects an excessive prefix', () => {
    expect(validateTarangIdPolicy(policy({ prefix: 'T'.repeat(25) }))).toHaveProperty('prefix')
  })

  it.each([0, 13, 1.5])('rejects invalid sequence padding %s', (sequencePadding) => {
    expect(validateTarangIdPolicy(policy({ sequencePadding }))).toHaveProperty('sequencePadding')
  })

  it.each([0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1])('rejects invalid starting sequence %s', (startingSequence) => {
    expect(validateTarangIdPolicy(policy({ startingSequence }))).toHaveProperty('startingSequence')
  })

  it('requires the starting sequence to fit the configured padding', () => {
    expect(validateTarangIdPolicy(policy({ sequencePadding: 3, startingSequence: 1000 }))).toHaveProperty('startingSequence')
  })

  it('rejects malformed edition identifiers', () => {
    expect(validateTarangIdPolicy(policy({ editionId: 'edition/a' }))).toHaveProperty('editionId')
  })
})
