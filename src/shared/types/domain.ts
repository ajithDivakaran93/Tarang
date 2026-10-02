export type EditionId = string
export type UserId = string
export type CompanyId = string

export interface EditionScoped {
  editionId: EditionId
}

export interface EditionMembership extends EditionScoped {
  userId: UserId
  tarangId: string
}

export interface CompanyMaster {
  id: CompanyId
  name: string
}

export interface EditionCompanyParticipation extends EditionScoped {
  companyId: CompanyId
  verificationStatus: 'pending' | 'verified' | 'rejected'
}
