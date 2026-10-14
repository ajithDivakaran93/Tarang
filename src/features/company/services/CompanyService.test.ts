import { describe, expect, it } from 'vitest'
import {
  CompanyNameConflictRepositoryError,
  type CompanyRepository,
} from '../repositories/CompanyRepository'
import type { Company, CompanyInput, CompanyStatus } from '../types/company'
import { CompanyService, CompanyValidationError, DuplicateCompanyError } from './CompanyService'
import { normalizeCompanyName } from './companyValidation'

class MemoryCompanyRepository implements CompanyRepository {
  items: Company[] = []
  async list() { return this.items }
  async getById(id: string) { return this.items.find((item) => item.id === id) ?? null }
  async findByNormalizedName(name: string) { return this.items.find((item) => item.normalizedName === name) ?? null }
  async create(input: CompanyInput & { normalizedName: string }) {
    const now = new Date()
    const item: Company = { id: `company-${this.items.length + 1}`, name: input.name.trim(), normalizedName: input.normalizedName, shortName: input.shortName.trim() || null, website: input.website.trim() || null, status: 'ACTIVE', createdAt: now, updatedAt: now }
    this.items.push(item)
    return item
  }
  async update(id: string, input: CompanyInput & { normalizedName: string }) {
    const current = (await this.getById(id)) as Company
    const updated = { ...current, name: input.name.trim(), normalizedName: input.normalizedName, shortName: input.shortName.trim() || null, website: input.website.trim() || null, updatedAt: new Date() }
    this.items = this.items.map((item) => item.id === id ? updated : item)
    return updated
  }
  async setStatus(id: string, status: CompanyStatus) {
    const current = (await this.getById(id)) as Company
    const updated = { ...current, status, updatedAt: new Date() }
    this.items = this.items.map((item) => item.id === id ? updated : item)
    return updated
  }
}

const validInput = (name = 'UST Global'): CompanyInput => ({ name, shortName: 'UST', website: 'https://www.ust.com' })

describe('CompanyService', () => {
  it('normalizes case and repeated whitespace', () => {
    expect(normalizeCompanyName('  UST   Global  ')).toBe('ust global')
  })

  it('validates create and update inputs', async () => {
    const service = new CompanyService(new MemoryCompanyRepository())
    await expect(service.create({ name: ' ', shortName: '', website: 'invalid' })).rejects.toBeInstanceOf(CompanyValidationError)
  })

  it('prevents obvious normalized duplicates', async () => {
    const service = new CompanyService(new MemoryCompanyRepository())
    await service.create(validInput())
    await expect(service.create(validInput(' ust   global '))).rejects.toBeInstanceOf(DuplicateCompanyError)
  })

  it('maps an authoritative backend name conflict to the existing service error', async () => {
    const repository = new MemoryCompanyRepository()
    repository.create = async () => { throw new CompanyNameConflictRepositoryError() }
    const service = new CompanyService(repository)
    await expect(service.create(validInput())).rejects.toBeInstanceOf(DuplicateCompanyError)
  })

  it('edits a company and rejects a conflicting rename', async () => {
    const service = new CompanyService(new MemoryCompanyRepository())
    const first = await service.create(validInput('UST Global'))
    const second = await service.create(validInput('Infosys'))
    await expect(service.update(second.id, validInput(' UST   GLOBAL '))).rejects.toBeInstanceOf(DuplicateCompanyError)
    await expect(service.update(first.id, { ...validInput('UST Global'), shortName: 'USTG' })).resolves.toMatchObject({ shortName: 'USTG' })
  })

  it('keeps inactive companies and allows reactivation', async () => {
    const service = new CompanyService(new MemoryCompanyRepository())
    const company = await service.create(validInput())
    await expect(service.setStatus(company.id, 'INACTIVE')).resolves.toMatchObject({ status: 'INACTIVE' })
    expect(await service.list()).toHaveLength(1)
    await expect(service.setStatus(company.id, 'ACTIVE')).resolves.toMatchObject({ status: 'ACTIVE' })
  })
})
