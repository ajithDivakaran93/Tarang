export type CompanyStatus = 'ACTIVE' | 'INACTIVE'

export interface Company {
  id: string
  name: string
  normalizedName: string
  shortName: string | null
  status: CompanyStatus
  website: string | null
  createdAt: Date
  updatedAt: Date
}

export interface CompanyInput {
  name: string
  shortName: string
  website: string
}
