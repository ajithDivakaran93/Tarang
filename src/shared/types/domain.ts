export type EditionId = string
export type UserId = string
export type CompanyId = string

export interface EditionScoped {
  editionId: EditionId
}

export interface CompanyMaster {
  id: CompanyId
  name: string
}

export interface EditionCompanyParticipation extends EditionScoped {
  companyId: CompanyId
  verificationStatus: 'pending' | 'verified' | 'rejected'
}
