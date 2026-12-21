import { httpsCallable } from 'firebase/functions'
import { functions } from '@/lib/firebase'

/** Server-verified grants for the current authenticated caller, not public catalogue visibility. */
export async function listMyTestEditionIds(): Promise<string[]> {
  const response = await httpsCallable<Record<string, never>, { editionIds: string[] }>(functions, 'listMyTestEditions')({})
  return [...new Set(response.data.editionIds)]
}
