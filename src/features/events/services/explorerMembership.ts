import type { Edition } from '@/features/editions/types/edition'
import { listMyTestEditionIds } from '@/features/editions/services/testEditionDiscovery'
import { membershipService } from '@/features/membership/services/membershipServiceInstance'

/** A public test programme is not a tester grant. Check server-issued grants even for
 * admin accounts (whose Firestore membership read permissions are broader). */
export async function getExplorerMembership(
  edition: Edition,
  uid: string,
  membershipReader: Pick<typeof membershipService, 'getOwnMembership'> = membershipService,
) {
  if (edition.isTest && !(await listMyTestEditionIds()).includes(edition.id)) return { allowed: false, joined: false }
  const membership = await membershipReader.getOwnMembership(edition.id, uid)
  return { allowed: true, joined: Boolean(membership && membership.editionId === edition.id && membership.userId === uid) }
}
