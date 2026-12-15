import { httpsCallable } from 'firebase/functions'
import { functions } from '@/lib/firebase/client'

export type ParticipantCategory = 'MEN' | 'WOMEN' | 'UNSPECIFIED'
export async function setParticipantEligibility(editionId: string, userId: string, category: ParticipantCategory) {
  await httpsCallable<{ editionId: string; userId: string; category: ParticipantCategory }, { editionId: string; userId: string }>(functions, 'setParticipantEligibility')({ editionId, userId, category })
}
