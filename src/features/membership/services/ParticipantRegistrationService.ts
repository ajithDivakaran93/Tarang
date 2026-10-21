import type { Company } from '@/features/company/types/company'
import type { CompanyRequest, EditionMembershipContract } from '../types/membership'
import {
  ParticipantRegistrationRepositoryError,
  type ParticipantRegistrationRepository,
} from '../repositories/ParticipantRegistrationRepository'
import {
  hasValidationErrors,
  validateEditionMembership,
  validateFirebaseIdentifier,
  validateRequestedCompanyName,
} from './membershipValidation'

export class ParticipantRegistrationError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'ParticipantRegistrationError'
  }
}

function requireIdentifier(value: string, label: string) {
  const error = validateFirebaseIdentifier(value, label)
  if (error) throw new ParticipantRegistrationError('invalid-input', error)
}

function mapActionError(error: unknown): never {
  if (error instanceof ParticipantRegistrationError) throw error
  if (!(error instanceof ParticipantRegistrationRepositoryError)) {
    throw new ParticipantRegistrationError(
      'unavailable',
      'Registration services are unavailable right now. No registration change was made.',
    )
  }
  const { code } = error
  const messages: Record<string, string> = {
    unauthenticated: 'Your session has expired. Sign in again before continuing.',
    'invalid-argument': 'The submitted registration information is invalid. Review it and try again.',
    'failed-precondition': 'Registration can no longer continue in its current state. Refresh and review the latest edition details.',
    'already-exists': 'A membership, matching company, or different pending request already exists. Refresh to see the latest state.',
    'permission-denied': 'This account is not eligible to complete this registration action.',
    'not-found': 'Required registration information is no longer available.',
    'resource-exhausted': 'Registration is temporarily busy. Wait a moment and try again.',
    internal: 'Registration could not be completed right now. No browser-generated membership was created.',
    unavailable: 'Registration services are temporarily unavailable. Try again shortly.',
  }
  throw new ParticipantRegistrationError(
    code,
    messages[code] ?? 'Registration could not be completed right now. No registration change was made.',
  )
}

export interface ParticipantRegistrationGateway {
  listActiveCompanies(): Promise<Company[]>
  getPendingCompanyRequest(editionId: string, userId: string): Promise<CompanyRequest | null>
  joinEdition(editionId: string, userId: string, companyId: string): Promise<EditionMembershipContract>
  submitCompanyRequest(editionId: string, requestedName: string): Promise<void>
  withdrawCompanyRequest(editionId: string, requestId: string): Promise<void>
}

export class ParticipantRegistrationService implements ParticipantRegistrationGateway {
  constructor(private readonly repository: ParticipantRegistrationRepository) {}

  async listActiveCompanies() {
    const companies = await this.repository.listActiveCompanies()
    if (companies.some((company) => company.status !== 'ACTIVE')) {
      throw new ParticipantRegistrationError('invalid-data', 'Company information is unavailable.')
    }
    return [...companies].sort((left, right) => left.name.localeCompare(right.name))
  }

  async getPendingCompanyRequest(editionId: string, userId: string) {
    requireIdentifier(editionId, 'Edition ID')
    requireIdentifier(userId, 'User ID')
    const request = await this.repository.getPendingCompanyRequest(editionId, userId)
    if (request && (request.editionId !== editionId || request.userId !== userId || request.status !== 'PENDING')) {
      throw new ParticipantRegistrationError('invalid-data', 'Company request information is unavailable.')
    }
    return request
  }

  async joinEdition(editionId: string, userId: string, companyId: string) {
    requireIdentifier(editionId, 'Edition ID')
    requireIdentifier(userId, 'User ID')
    requireIdentifier(companyId, 'Company ID')
    try {
      const membership = await this.repository.joinEdition(editionId, companyId)
      if (
        membership.editionId !== editionId
        || membership.userId !== userId
        || membership.companyId !== companyId
        || hasValidationErrors(validateEditionMembership(membership))
      ) {
        throw new ParticipantRegistrationError('invalid-data', 'The server returned an invalid membership result.')
      }
      return membership
    } catch (error) {
      mapActionError(error)
    }
  }

  async submitCompanyRequest(editionId: string, requestedName: string) {
    requireIdentifier(editionId, 'Edition ID')
    const nameError = validateRequestedCompanyName(requestedName)
    if (nameError) throw new ParticipantRegistrationError('invalid-input', nameError)
    try {
      const result = await this.repository.submitCompanyRequest(editionId, requestedName.trim())
      if (result.editionId !== editionId || result.status !== 'PENDING') {
        throw new ParticipantRegistrationError('invalid-data', 'The server returned an invalid company request result.')
      }
    } catch (error) {
      mapActionError(error)
    }
  }

  async withdrawCompanyRequest(editionId: string, requestId: string) {
    requireIdentifier(editionId, 'Edition ID')
    requireIdentifier(requestId, 'Company request ID')
    try {
      const result = await this.repository.withdrawCompanyRequest(editionId, requestId)
      if (result.editionId !== editionId || result.requestId !== requestId || result.status !== 'WITHDRAWN') {
        throw new ParticipantRegistrationError('invalid-data', 'The server returned an invalid withdrawal result.')
      }
    } catch (error) {
      mapActionError(error)
    }
  }
}
