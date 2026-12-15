import { httpsCallable } from 'firebase/functions'
import { functions } from '@/lib/firebase'
import type { GroupRoster, GroupRosterMember } from '../types/groupRoster'

export async function getGroupRoster(editionId: string, registrationId: string) {
  return (await httpsCallable<{ editionId: string; registrationId: string }, GroupRoster | null>(functions, 'getGroupRoster')({ editionId, registrationId })).data
}
export async function updateGroupRoster(editionId: string, registrationId: string, members: GroupRosterMember[], revision: number) {
  return (await httpsCallable<{ editionId: string; registrationId: string; members: GroupRosterMember[]; revision: number }, GroupRoster>(functions, 'updateGroupRoster')({ editionId, registrationId, members, revision })).data
}
