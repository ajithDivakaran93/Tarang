import { httpsCallable } from 'firebase/functions'
import { functions } from '@/lib/firebase/client'
export type SharedQuota = { editionId: string; quotaId: string; eventIds: string[]; maximum: number }
export async function listSharedQuotas(editionId: string) {
  return (await httpsCallable<{ editionId: string }, { quotas: SharedQuota[] }>(functions, 'listSharedCompanyQuotas')({ editionId })).data.quotas
}
export async function saveSharedQuota(quota: SharedQuota) {
  return (await httpsCallable<SharedQuota, SharedQuota>(functions, 'saveSharedCompanyQuota')(quota)).data
}
