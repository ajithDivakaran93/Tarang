import type { Company, CompanyInput, CompanyStatus } from '../types/company'

export class CompanyNameConflictRepositoryError extends Error {}

export interface CompanyRepository {
  list(): Promise<Company[]>
  getById(id: string): Promise<Company | null>
  findByNormalizedName(normalizedName: string): Promise<Company | null>
  create(input: CompanyInput & { normalizedName: string }): Promise<Company>
  update(id: string, input: CompanyInput & { normalizedName: string }): Promise<Company>
  setStatus(id: string, status: CompanyStatus): Promise<Company>
}
