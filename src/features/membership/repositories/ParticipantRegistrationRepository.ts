import type { Company } from '@/features/company/types/company'
import type {
  CompanyRequest,
  EditionMembershipContract,
} from '../types/membership'

export interface CompanyRequestActionResult {
  requestId: string
  editionId: string
  requestedName: string
  status: 'PENDING' | 'WITHDRAWN'
}

export class ParticipantRegistrationRepositoryError extends Error {
  constructor(public readonly code: string) {
    super('Participant registration repository operation failed.')
    this.name = 'ParticipantRegistrationRepositoryError'
  }
}

export interface ParticipantRegistrationRepository {
  listActiveCompanies(): Promise<Company[]>
  getPendingCompanyRequest(editionId: string, userId: string): Promise<CompanyRequest | null>
  joinEdition(editionId: string, companyId: string): Promise<EditionMembershipContract>
  submitCompanyRequest(editionId: string, requestedName: string): Promise<CompanyRequestActionResult>
  withdrawCompanyRequest(editionId: string, requestId: string): Promise<CompanyRequestActionResult>
}
