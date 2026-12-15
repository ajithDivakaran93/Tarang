import { httpsCallable } from 'firebase/functions'
import { functions } from '@/lib/firebase/client'
export async function grantModelConsent(editionId: string, eventId: string, competitorTarangId: string, decision: 'GRANT' | 'REVOKE') {
  return (await httpsCallable<{ editionId: string; eventId: string; competitorTarangId: string; decision: 'GRANT' | 'REVOKE' }, { decision: string }>(functions, 'grantModelConsent')({ editionId, eventId, competitorTarangId, decision })).data
}
