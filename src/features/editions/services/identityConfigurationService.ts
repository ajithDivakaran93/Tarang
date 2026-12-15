import { httpsCallable } from 'firebase/functions'
import { functions } from '@/lib/firebase'
import type { ParticipantIdentityPolicyContract } from '@/features/membership/types/membership'

export interface IdentityConfiguration {
  policy: ParticipantIdentityPolicyContract | null
  locked: boolean
}

export async function getIdentityConfiguration(editionId: string) {
  const call = httpsCallable<{ editionId: string }, IdentityConfiguration>(functions, 'getParticipantIdentityConfiguration')
  return (await call({ editionId })).data
}

export async function saveIdentityConfiguration(policy: ParticipantIdentityPolicyContract) {
  const call = httpsCallable<ParticipantIdentityPolicyContract, IdentityConfiguration>(functions, 'saveParticipantIdentityConfiguration')
  return (await call(policy)).data
}
