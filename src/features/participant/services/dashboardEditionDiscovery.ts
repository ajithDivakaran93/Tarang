import { httpsCallable } from 'firebase/functions'
import { functions } from '@/lib/firebase'
import { publicEditionService } from '@/features/editions/services/publicEditionServiceInstance'
import type { Edition } from '@/features/editions/types/edition'

export async function discoverDashboardEditions(): Promise<{ editions: Edition[]; testDiscoveryUnavailable: boolean }> {
  const result = await publicEditionService.discover()
  try {
    const response = await httpsCallable<Record<string, never>, {editionIds: string[]}>(functions, 'listMyTestEditions')({})
    const ids = [...new Set(response.data.editionIds)]
    const tests = await Promise.all(ids.map(id => publicEditionService.getById(id)))
    const list = tests.filter((edition): edition is Edition => edition !== null && edition.isTest === true && !edition.isPublic)
    return { editions: [...new Map([...result.editions, ...list].map(edition => [edition.id, edition])).values()], testDiscoveryUnavailable: false }
  } catch {
    return { editions: result.editions, testDiscoveryUnavailable: true }
  }
}
