import type { CompanyAccountSummary, CompanyDirectoryPage, CompanyBatchItemInput, CompanyBatchPreview, CompanyBatchSubmissionResult, CompanyCheckoutPreparation, CompanyPortalSnapshot, CompanyRole } from './companyPortal'

export interface CompanyBatchInput {
  editionId: string
  companyId: string
  items: CompanyBatchItemInput[]
  idempotencyKey: string
}

export interface CompanyBatchUpdateInput extends Omit<CompanyBatchInput, 'idempotencyKey'> {
  batchId: string
}

export interface CompanyPortalGateway {
  listDirectory(editionId: string, companyId: string, kind: 'employees' | 'registrations', cursor: string | null): Promise<CompanyDirectoryPage>
  snapshot(editionId: string): Promise<CompanyPortalSnapshot>
  requestAccount(editionId: string, companyId: string): Promise<{ status: string }>
  createInvitation(editionId: string, companyId: string, type: 'ASSOCIATE' | 'REPRESENTATIVE', role: CompanyRole | null): Promise<{ invitationId: string; token: string; expiresAt: string }>
  revokeInvitation(editionId: string, companyId: string, invitationId: string): Promise<unknown>
  acceptInvitation(token: string): Promise<{ editionId: string; companyId: string; type: string; status: string }>
  verifyAssociate(editionId: string, companyId: string, userId: string, decision: 'VERIFY' | 'REVOKE'): Promise<unknown>
  previewBatch(input: CompanyBatchInput): Promise<CompanyBatchPreview>
  createBatch(input: CompanyBatchInput): Promise<{ batchId: string; status: string }>
  updateBatch(input: CompanyBatchUpdateInput): Promise<{ batchId: string; status: string }>
  submitBatch(editionId: string, companyId: string, batchId: string): Promise<CompanyBatchSubmissionResult>
  prepareCheckout(editionId: string, companyId: string, batchId: string): Promise<CompanyCheckoutPreparation>
  listAccountsForAdmin(editionId: string): Promise<CompanyAccountSummary[]>
  reviewAccount(editionId: string, companyId: string, decision: 'APPROVE' | 'REJECT' | 'REVOKE'): Promise<unknown>
}
