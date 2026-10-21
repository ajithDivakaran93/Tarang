import { describe, expect, it, vi } from 'vitest'
import type { Company } from '@/features/company/types/company'
import {
  ParticipantRegistrationRepositoryError,
  type ParticipantRegistrationRepository,
} from '../repositories/ParticipantRegistrationRepository'
import type { CompanyRequest, EditionMembershipContract } from '../types/membership'
import {
  ParticipantRegistrationError,
  ParticipantRegistrationService,
} from './ParticipantRegistrationService'

function company(id: string, name: string, status: 'ACTIVE' | 'INACTIVE' = 'ACTIVE'): Company {
  return {
    id,
    name,
    normalizedName: name.toLowerCase(),
    shortName: null,
    status,
    website: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  }
}

const membership: EditionMembershipContract = {
  editionId: 'edition-a',
  userId: 'user-a',
  tarangId: 'TRG-00001',
  companyId: 'company-a',
  companyNameSnapshot: 'Acme Technologies',
}

const pendingRequest: CompanyRequest = {
  id: 'request-a',
  editionId: 'edition-a',
  userId: 'user-a',
  requestedName: 'New Company',
  normalizedRequestedName: 'new company',
  status: 'PENDING',
  resolutionDecision: null,
  resolvedCompanyId: null,
  resolvedAt: null,
  resolvedByUid: null,
  createdAt: new Date(),
  updatedAt: new Date(),
}

function repository(overrides: Partial<ParticipantRegistrationRepository> = {}): ParticipantRegistrationRepository {
  return {
    listActiveCompanies: vi.fn(async () => []),
    getPendingCompanyRequest: vi.fn(async () => null),
    joinEdition: vi.fn(async () => membership),
    submitCompanyRequest: vi.fn(async () => ({ requestId: 'request-a', editionId: 'edition-a', requestedName: 'New Company', status: 'PENDING' })),
    withdrawCompanyRequest: vi.fn(async () => ({ requestId: 'request-a', editionId: 'edition-a', requestedName: 'New Company', status: 'WITHDRAWN' })),
    ...overrides,
  }
}

describe('ParticipantRegistrationService', () => {
  it('returns only active companies in deterministic display-name order', async () => {
    const service = new ParticipantRegistrationService(repository({
      listActiveCompanies: vi.fn(async () => [company('b', 'Zeta'), company('a', 'Acme')]),
    }))
    await expect(service.listActiveCompanies()).resolves.toEqual([
      expect.objectContaining({ name: 'Acme' }),
      expect.objectContaining({ name: 'Zeta' }),
    ])
  })

  it('fails closed if an inactive company reaches the participant service', async () => {
    const service = new ParticipantRegistrationService(repository({
      listActiveCompanies: vi.fn(async () => [company('legacy', 'Legacy', 'INACTIVE')]),
    }))
    await expect(service.listActiveCompanies()).rejects.toMatchObject({ code: 'invalid-data' })
  })

  it('validates edition, user and company identifiers before joining', async () => {
    const joinEdition = vi.fn<ParticipantRegistrationRepository['joinEdition']>()
    const service = new ParticipantRegistrationService(repository({ joinEdition }))
    await expect(service.joinEdition('../edition', 'user-a', 'company-a')).rejects.toBeInstanceOf(ParticipantRegistrationError)
    expect(joinEdition).not.toHaveBeenCalled()
  })

  it('accepts only a server result matching the authenticated registration scope', async () => {
    const service = new ParticipantRegistrationService(repository())
    await expect(service.joinEdition('edition-a', 'user-a', 'company-a')).resolves.toEqual(membership)

    const mismatched = new ParticipantRegistrationService(repository({
      joinEdition: vi.fn(async () => ({ ...membership, userId: 'other-user' })),
    }))
    await expect(mismatched.joinEdition('edition-a', 'user-a', 'company-a')).rejects.toMatchObject({ code: 'invalid-data' })
  })

  it('trims and validates Other Company submissions', async () => {
    const submitCompanyRequest = vi.fn(async () => ({ requestId: 'request-a', editionId: 'edition-a', requestedName: 'New Company', status: 'PENDING' as const }))
    const service = new ParticipantRegistrationService(repository({ submitCompanyRequest }))
    await service.submitCompanyRequest('edition-a', '  New Company  ')
    expect(submitCompanyRequest).toHaveBeenCalledWith('edition-a', 'New Company')
    await expect(service.submitCompanyRequest('edition-a', '   ')).rejects.toMatchObject({ code: 'invalid-input' })
  })

  it('validates pending-request ownership and withdrawal responses', async () => {
    const service = new ParticipantRegistrationService(repository({
      getPendingCompanyRequest: vi.fn(async () => pendingRequest),
    }))
    await expect(service.getPendingCompanyRequest('edition-a', 'user-a')).resolves.toEqual(pendingRequest)
    await expect(service.withdrawCompanyRequest('edition-a', 'request-a')).resolves.toBeUndefined()
  })

  it('maps callable failures to stable participant-safe messages', async () => {
    const service = new ParticipantRegistrationService(repository({
      joinEdition: vi.fn(async () => { throw new ParticipantRegistrationRepositoryError('failed-precondition') }),
    }))
    await expect(service.joinEdition('edition-a', 'user-a', 'company-a')).rejects.toMatchObject({
      code: 'failed-precondition',
      message: expect.stringContaining('Registration can no longer continue'),
    })
  })
})
