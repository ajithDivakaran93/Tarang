import { describe, expect, it, vi } from 'vitest'
import type { PublicEditionRepository } from '../repositories/PublicEditionRepository'
import { DEFAULT_EDITION_FEATURE_FLAGS, type Edition, type EditionStatus } from '../types/edition'
import { PublicEditionService, selectFeaturedEdition } from './PublicEditionService'
import { getRegistrationAvailability, registrationStatusMessage } from './publicEditionPresentation'

function edition(overrides: Partial<Edition> = {}): Edition {
  return {
    id: 'edition-a',
    name: 'Tarang Kerala',
    code: 'tarang-kerala',
    seasonLabel: null,
    status: 'REGISTRATION_OPEN',
    startDate: new Date('2028-02-10T09:00:00Z'),
    endDate: new Date('2028-02-12T18:00:00Z'),
    registrationOpenAt: new Date('2028-01-01T09:00:00Z'),
    registrationCloseAt: new Date('2028-01-31T18:00:00Z'),
    isPublic: true,
    isFeatured: false,
    branding: { title: null, subtitle: null, logoUrl: null },
    featureFlags: { ...DEFAULT_EDITION_FEATURE_FLAGS },
    createdAt: new Date('2027-06-01T00:00:00Z'),
    updatedAt: new Date('2027-06-01T00:00:00Z'),
    ...overrides,
  }
}

function repository(items: Edition[]): PublicEditionRepository {
  return {
    listPublic: async () => items,
    listTestProgrammes: async () => items,
    getPublicById: async (id) => items.find((item) => item.id === id) ?? null,
  }
}

describe('PublicEditionService', () => {
  it('filters non-public repository data as defense in depth', async () => {
    const service = new PublicEditionService(repository([
      edition(),
      edition({ id: 'private-edition', isPublic: false }),
    ]))
    await expect(service.discover()).resolves.toMatchObject({ editions: [{ id: 'edition-a' }] })
  })

  it('includes open test programmes only when explicitly requested, never featuring them', async () => {
    const openTest = edition({ id: 'open-test', isPublic: false, isTest: true })
    const draftTest = edition({ id: 'draft-test', isPublic: false, isTest: true, status: 'DRAFT' })
    const service = new PublicEditionService(repository([edition(), openTest, draftTest]))
    expect((await service.discover()).editions.map(item => item.id)).toEqual(['edition-a'])
    const result = await service.discover(true)
    expect(result.editions.map(item => item.id)).toEqual(['edition-a', 'open-test'])
    expect(result.featuredEdition).toBeNull()
  })

  it('selects the first explicitly featured public edition', async () => {
    const featured = edition({ id: 'featured', isFeatured: true, startDate: new Date('2029-01-01') })
    const discovery = await new PublicEditionService(repository([edition(), featured])).discover()
    expect(discovery.featuredEdition?.id).toBe('featured')
    expect(selectFeaturedEdition([edition({ isPublic: false, isFeatured: true })])).toBeNull()
  })

  it('selects deterministically when multiple featured editions have identical dates and names', async () => {
    const laterId = edition({ id: 'featured-z', isFeatured: true })
    const earlierId = edition({ id: 'featured-a', isFeatured: true })
    const discovery = await new PublicEditionService(repository([laterId, earlierId])).discover()
    expect(discovery.featuredEdition?.id).toBe('featured-a')
  })

  it.each<[EditionStatus, 'OPEN' | 'UPCOMING' | 'CLOSED']>([
    ['DRAFT', 'UPCOMING'],
    ['REGISTRATION_OPEN', 'OPEN'],
    ['CONFIGURATION', 'UPCOMING'],
    ['REGISTRATION_CLOSED', 'CLOSED'],
    ['LIVE', 'CLOSED'],
    ['RESULT_FINALIZATION', 'CLOSED'],
    ['COMPLETED', 'CLOSED'],
    ['ARCHIVED', 'CLOSED'],
  ])('presents %s registration as %s', (status, expected) => {
    expect(getRegistrationAvailability(status)).toBe(expected)
    expect(registrationStatusMessage(edition({ status }))).toBeTruthy()
  })

  it('rejects invalid document IDs without reading Firestore', async () => {
    const getPublicById = vi.fn<PublicEditionRepository['getPublicById']>()
    const service = new PublicEditionService({ listPublic: async () => [], listTestProgrammes: async () => [], getPublicById })
    await expect(service.getById('../private')).resolves.toBeNull()
    await expect(service.getById(' invalid ')).resolves.toBeNull()
    expect(getPublicById).not.toHaveBeenCalled()
  })

  it('does not return a private detail record', async () => {
    const service = new PublicEditionService(repository([edition({ isPublic: false })]))
    await expect(service.getById('edition-a')).resolves.toBeNull()
  })
})
