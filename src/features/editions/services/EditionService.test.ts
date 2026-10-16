import { describe, expect, it } from 'vitest'
import type { EditionRepository } from '../repositories/EditionRepository'
import { DEFAULT_EDITION_FEATURE_FLAGS, type Edition, type EditionInput, type EditionStatus, type EditionUpdateInput } from '../types/edition'
import { EditionService, EditionValidationError } from './EditionService'
import { assertAllowedEditionTransition, getNextEditionStatus } from './editionLifecycle'

class MemoryEditionRepository implements EditionRepository {
  items: Edition[] = []

  async list() { return this.items }
  async getById(id: string) { return this.items.find((item) => item.id === id) ?? null }
  async findByCode(code: string) { return this.items.find((item) => item.code === code) ?? null }
  async create(input: EditionInput) {
    const now = new Date()
    const item: Edition = {
      ...input,
      id: `edition-${this.items.length + 1}`,
      seasonLabel: input.seasonLabel || null,
      branding: { title: input.branding.title || null, subtitle: input.branding.subtitle || null, logoUrl: input.branding.logoUrl || null },
      status: 'DRAFT',
      createdAt: now,
      updatedAt: now,
    }
    this.items.push(item)
    return item
  }
  async update(id: string, input: EditionUpdateInput) {
    const current = (await this.getById(id)) as Edition
    const updated: Edition = { ...current, ...input, seasonLabel: input.seasonLabel || null, branding: { title: input.branding.title || null, subtitle: input.branding.subtitle || null, logoUrl: input.branding.logoUrl || null }, updatedAt: new Date() }
    this.items = this.items.map((item) => item.id === id ? updated : item)
    return updated
  }
  async transition(id: string, expectedStatus: EditionStatus, nextStatus: EditionStatus) {
    const current = (await this.getById(id)) as Edition
    if (current.status !== expectedStatus) throw new Error('Stale status')
    const updated = { ...current, status: nextStatus, updatedAt: new Date() }
    this.items = this.items.map((item) => item.id === id ? updated : item)
    return updated
  }
}

function validInput(overrides: Partial<EditionInput> = {}): EditionInput {
  return {
    name: 'Tarang 2027',
    code: 'tarang-2027',
    seasonLabel: 'Season 4',
    startDate: new Date('2027-02-10T09:00:00'),
    endDate: new Date('2027-02-12T18:00:00'),
    registrationOpenAt: new Date('2027-01-01T09:00:00'),
    registrationCloseAt: new Date('2027-01-31T18:00:00'),
    isPublic: false,
    isFeatured: false,
    branding: { title: '', subtitle: '', logoUrl: '' },
    featureFlags: { ...DEFAULT_EDITION_FEATURE_FLAGS },
    ...overrides,
  }
}

describe('EditionService', () => {
  it('keeps the approved Season 4 draft configuration private without inventing dates or a document ID', async () => {
    const service = new EditionService(new MemoryEditionRepository())
    const configured = await service.create(validInput({
      name: 'Tarang Season 4',
      code: 'tarang-2027',
      seasonLabel: 'Season 4 | 2027',
      startDate: null,
      endDate: null,
      registrationOpenAt: null,
      registrationCloseAt: null,
      isPublic: false,
      isFeatured: false,
      branding: {
        title: 'Tarang Season 4',
        subtitle: 'Infopark, Kochi · January–February 2027',
        logoUrl: '',
      },
    }))

    expect(configured).toMatchObject({
      id: 'edition-1',
      code: 'tarang-2027',
      status: 'DRAFT',
      isPublic: false,
      isFeatured: false,
      startDate: null,
      endDate: null,
      registrationOpenAt: null,
      registrationCloseAt: null,
    })
    expect(configured.id).not.toBe(configured.code)
  })

  it('validates required creation fields', async () => {
    const service = new EditionService(new MemoryEditionRepository())
    await expect(service.create(validInput({ name: ' ', code: 'not valid!' }))).rejects.toBeInstanceOf(EditionValidationError)
  })

  it('rejects impossible festival and registration ranges', async () => {
    const service = new EditionService(new MemoryEditionRepository())
    await expect(service.create(validInput({ startDate: new Date('2027-03-01'), endDate: new Date('2027-02-01') }))).rejects.toMatchObject({ fields: { endDate: expect.any(String) } })
    await expect(service.create(validInput({ registrationOpenAt: new Date('2027-02-01'), registrationCloseAt: new Date('2027-01-01') }))).rejects.toMatchObject({ fields: { registrationCloseAt: expect.any(String) } })
  })

  it('persists feature flags on creation', async () => {
    const service = new EditionService(new MemoryEditionRepository())
    const edition = await service.create(validInput({ featureFlags: { ...DEFAULT_EDITION_FEATURE_FLAGS, companyPortal: true, qr: true } }))
    expect(edition.featureFlags).toMatchObject({ companyPortal: true, qr: true })
    expect(edition.status).toBe('DRAFT')
  })

  it('edits configuration without changing stable code or status', async () => {
    const repository = new MemoryEditionRepository()
    const service = new EditionService(repository)
    const created = await service.create(validInput())
    const { code, ...update } = validInput({ name: 'Tarang Kerala 2027', isPublic: true })
    expect(code).toBe('tarang-2027')
    const edited = await service.update(created.id, update)
    expect(edited.name).toBe('Tarang Kerala 2027')
    expect(edited.code).toBe('tarang-2027')
    expect(edited.status).toBe('DRAFT')
  })

  it('allows only the next lifecycle status', async () => {
    const repository = new MemoryEditionRepository()
    const service = new EditionService(repository)
    const created = await service.create(validInput())
    expect(getNextEditionStatus('DRAFT')).toBe('CONFIGURATION')
    await expect(service.transition(created.id, 'DRAFT', 'CONFIGURATION')).resolves.toMatchObject({ status: 'CONFIGURATION' })
    expect(() => assertAllowedEditionTransition('CONFIGURATION', 'LIVE')).toThrow()
    await expect(service.transition(created.id, 'CONFIGURATION', 'DRAFT')).rejects.toThrow()
  })
})
