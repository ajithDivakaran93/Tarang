import { FieldValue, type DocumentData, type Firestore } from 'firebase-admin/firestore'
import { isGender } from '../../src/features/auth/types/gender'
import { stableKey } from './eventRegistrationState'
import { isProvisionalParticipant } from './hrClaimIdentity'

export type EmailNotificationKind = 'SIGNUP_COMPLETED' | 'EDITION_JOINED' | 'REGISTRATION_PENDING_PAYMENT' | 'REGISTRATION_CONFIRMED'
export interface EmailNotificationIntent {
  kind: EmailNotificationKind
  recipientUid: string
  editionId: string | null
  sourceId: string
}

function validRecipient(uid: unknown): uid is string {
  return typeof uid === 'string' && uid.length > 0 && !uid.includes('/') && !isProvisionalParticipant(uid)
}

export function signupIntents(uid: string, before?: DocumentData, after?: DocumentData): EmailNotificationIntent[] {
  if (!validRecipient(uid) || !after || after.uid !== uid || before?.profileCompleted === true || after.profileCompleted !== true || after.status !== 'ACTIVE' || !isGender(after.gender) || typeof after.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(after.email)) return []
  return [{ kind: 'SIGNUP_COMPLETED', recipientUid: uid, editionId: null, sourceId: uid }]
}

export function editionJoinIntents(editionId: string, uid: string, after?: DocumentData): EmailNotificationIntent[] {
  if (!validRecipient(uid) || !after || after.editionId !== editionId || after.userId !== uid || typeof after.tarangId !== 'string' || !after.tarangId) return []
  return [{ kind: 'EDITION_JOINED', recipientUid: uid, editionId, sourceId: uid }]
}

export function registrationIntents(editionId: string, registrationId: string, before?: DocumentData, after?: DocumentData): EmailNotificationIntent[] {
  if (!after || after.editionId !== editionId || after.id !== registrationId || !Array.isArray(after.participantIds) || !Array.isArray(after.confirmedParticipantIds)) return []
  const kind = after.status === 'PENDING_PAYMENT' ? 'REGISTRATION_PENDING_PAYMENT' : after.status === 'CONFIRMED' ? 'REGISTRATION_CONFIRMED' : null
  if (!kind) return []
  const current = new Set<string>(after.confirmedParticipantIds.filter((uid: unknown): uid is string => validRecipient(uid) && after.participantIds.includes(uid)))
  const previous = before?.status === after.status && Array.isArray(before?.confirmedParticipantIds) ? new Set(before.confirmedParticipantIds) : new Set()
  return [...current].filter(uid => !previous.has(uid)).map(recipientUid => ({ kind, recipientUid, editionId, sourceId: registrationId }))
}

/** Provider-neutral, private outbox. No email address, personal data or delivery credential is stored.
 * Deterministic document IDs make retry and duplicate trigger delivery safe. */
export async function enqueueEmailNotifications(database: Firestore, intents: EmailNotificationIntent[]) {
  if (!intents.length) return
  await database.runTransaction(async transaction => {
    const records = intents.map(intent => ({ intent, ref: database.collection('emailNotifications').doc(stableKey(intent.kind, intent.recipientUid, intent.editionId ?? '', intent.sourceId)) }))
    const snapshots = await Promise.all(records.map(record => transaction.get(record.ref)))
    for (const [index, record] of records.entries()) {
      if (!snapshots[index].exists) transaction.create(record.ref, { ...record.intent, status: 'AWAITING_EMAIL_VERIFICATION', createdAt: FieldValue.serverTimestamp() })
    }
  })
}
