import type { CompanyRepository } from '../repositories/CompanyRepository'
import { CompanyNameConflictRepositoryError } from '../repositories/CompanyRepository'
import type { CompanyInput, CompanyStatus } from '../types/company'
import { hasCompanyValidationErrors, normalizeCompanyName, validateCompanyInput } from './companyValidation'

export class CompanyValidationError extends Error {
  constructor(public readonly fields: ReturnType<typeof validateCompanyInput>) {
    super('Review the highlighted company fields.')
  }
}

export class DuplicateCompanyError extends Error {
  constructor() {
    super('A company with this normalized name already exists.')
  }
}

export class CompanyService {
  constructor(private readonly repository: CompanyRepository) {}

  list() {
    return this.repository.list()
  }

  getById(id: string) {
    return this.repository.getById(id)
  }

  async create(input: CompanyInput) {
    const errors = validateCompanyInput(input)
    if (hasCompanyValidationErrors(errors)) throw new CompanyValidationError(errors)
    const normalizedName = normalizeCompanyName(input.name)
    if (await this.repository.findByNormalizedName(normalizedName)) throw new DuplicateCompanyError()
    try {
      return await this.repository.create({ ...input, normalizedName })
    } catch (error) {
      if (error instanceof CompanyNameConflictRepositoryError) throw new DuplicateCompanyError()
      throw error
    }
  }

  async update(id: string, input: CompanyInput) {
    const errors = validateCompanyInput(input)
    if (hasCompanyValidationErrors(errors)) throw new CompanyValidationError(errors)
    const normalizedName = normalizeCompanyName(input.name)
    const duplicate = await this.repository.findByNormalizedName(normalizedName)
    if (duplicate && duplicate.id !== id) throw new DuplicateCompanyError()
    try {
      return await this.repository.update(id, { ...input, normalizedName })
    } catch (error) {
      if (error instanceof CompanyNameConflictRepositoryError) throw new DuplicateCompanyError()
      throw error
    }
  }

  setStatus(id: string, status: CompanyStatus) {
    return this.repository.setStatus(id, status)
  }
}
