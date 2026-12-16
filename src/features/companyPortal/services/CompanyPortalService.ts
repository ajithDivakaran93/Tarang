import { httpsCallable } from 'firebase/functions'
import { functions } from '@/lib/firebase/client'
import type { CompanyBatchInput, CompanyBatchUpdateInput, CompanyPortalGateway } from '../types/gateway'
import type { CompanyAccountSummary, CompanyDirectoryPage, CompanyBatchPreview, CompanyBatchSubmissionResult, CompanyCheckoutPreparation, CompanyPortalSnapshot, CompanyRole } from '../types/companyPortal'

export class FirebaseCompanyPortalService implements CompanyPortalGateway {
  listDirectory(editionId: string, companyId: string, kind: 'employees' | 'registrations', cursor: string | null) {
    return httpsCallable<{ editionId: string; companyId: string; kind: string; cursor: string | null }, CompanyDirectoryPage>(functions, 'listCompanyDirectory')({ editionId, companyId, kind, cursor }).then(result => result.data)
  }

  snapshot(editionId: string) {
    return httpsCallable<{ editionId: string }, CompanyPortalSnapshot>(functions, 'getCompanyPortal')({ editionId }).then((result) => result.data)
  }

  requestAccount(editionId: string, companyId: string) {
    return httpsCallable<{ editionId: string; companyId: string }, { status: string }>(functions, 'requestCompanyAccount')({ editionId, companyId }).then((result) => result.data)
  }

  createInvitation(editionId: string, companyId: string, type: 'ASSOCIATE' | 'REPRESENTATIVE', role: CompanyRole | null) {
    return httpsCallable<{ editionId: string; companyId: string; type: string; role: CompanyRole | null }, { invitationId: string; token: string; expiresAt: string }>(functions, 'createCompanyInvitation')({ editionId, companyId, type, role }).then((result) => result.data)
  }

  revokeInvitation(editionId: string, companyId: string, invitationId: string) {
    return httpsCallable(functions, 'revokeCompanyInvitation')({ editionId, companyId, invitationId }).then((result) => result.data)
  }

  acceptInvitation(token: string) {
    return httpsCallable<{ token: string }, { editionId: string; companyId: string; type: string; status: string }>(functions, 'acceptCompanyInvitation')({ token }).then((result) => result.data)
  }

  verifyAssociate(editionId: string, companyId: string, userId: string, decision: 'VERIFY' | 'REVOKE') {
    return httpsCallable(functions, 'verifyCompanyAssociate')({ editionId, companyId, userId, decision }).then((result) => result.data)
  }

  previewBatch(input: CompanyBatchInput) {
    return httpsCallable<CompanyBatchInput, CompanyBatchPreview>(functions, 'previewCompanyBatch')(input).then((result) => result.data)
  }

  createBatch(input: CompanyBatchInput) {
    return httpsCallable<CompanyBatchInput, { batchId: string; status: string }>(functions, 'createCompanyBatch')(input).then((result) => result.data)
  }

  updateBatch(input: CompanyBatchUpdateInput) {
    return httpsCallable<CompanyBatchUpdateInput, { batchId: string; status: string }>(functions, 'updateCompanyBatch')(input).then((result) => result.data)
  }

  submitBatch(editionId: string, companyId: string, batchId: string) {
    return httpsCallable<{ editionId: string; companyId: string; batchId: string }, CompanyBatchSubmissionResult>(functions, 'submitCompanyBatch')({ editionId, companyId, batchId }).then((result) => result.data)
  }

  prepareCheckout(editionId: string, companyId: string, batchId: string) {
    return httpsCallable<{ editionId: string; companyId: string; batchId: string }, CompanyCheckoutPreparation>(functions, 'prepareCompanyBatchCheckout')({ editionId, companyId, batchId }).then((result) => result.data)
  }

  listAccountsForAdmin(editionId: string) {
    return httpsCallable<{ editionId: string }, { accounts: CompanyAccountSummary[] }>(functions, 'listCompanyAccountsForAdmin')({ editionId }).then((result) => result.data.accounts)
  }

  reviewAccount(editionId: string, companyId: string, decision: 'APPROVE' | 'REJECT' | 'REVOKE') {
    return httpsCallable(functions, 'reviewCompanyAccount')({ editionId, companyId, decision }).then((result) => result.data)
  }
}
