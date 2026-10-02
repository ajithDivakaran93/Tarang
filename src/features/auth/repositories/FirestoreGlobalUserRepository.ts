import {
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  Timestamp,
  updateDoc,
  type DocumentData,
  type DocumentSnapshot,
  type Firestore,
} from 'firebase/firestore'
import { firestore } from '@/lib/firebase'
import type { GlobalProfileInput, GlobalUser, VerifiedAuthIdentity } from '../types/globalUser'
import type { GlobalUserRepository } from './GlobalUserRepository'

const USER_FIELDS = [
  'uid',
  'mobileE164',
  'mobileVerified',
  'fullName',
  'email',
  'status',
  'profileCompleted',
  'createdAt',
  'updatedAt',
] as const

function parseGlobalUser(snapshot: DocumentSnapshot<DocumentData>): GlobalUser {
  if (!snapshot.exists()) {
    throw new Error('Global user document was not found after it was created')
  }

  const data = snapshot.data()
  const hasExactFields =
    Object.keys(data).length === USER_FIELDS.length && USER_FIELDS.every((field) => field in data)

  if (
    !hasExactFields ||
    typeof data.uid !== 'string' ||
    typeof data.mobileE164 !== 'string' ||
    data.mobileVerified !== true ||
    (data.fullName !== null && typeof data.fullName !== 'string') ||
    (data.email !== null && typeof data.email !== 'string') ||
    !['ACTIVE', 'SUSPENDED', 'DEACTIVATED'].includes(data.status) ||
    typeof data.profileCompleted !== 'boolean' ||
    !(data.createdAt instanceof Timestamp) ||
    !(data.updatedAt instanceof Timestamp)
  ) {
    throw new Error('Global user document has an invalid shape')
  }

  return data as GlobalUser
}

export class FirestoreGlobalUserRepository implements GlobalUserRepository {
  constructor(private readonly database: Firestore = firestore) {}

  async resolveOrCreate(identity: VerifiedAuthIdentity): Promise<GlobalUser> {
    if (!identity.phoneNumber) {
      throw new Error('A Firebase-verified phone number is required')
    }

    const userRef = doc(this.database, 'users', identity.uid)

    await runTransaction(this.database, async (transaction) => {
      const existing = await transaction.get(userRef)
      if (existing.exists()) return

      transaction.set(userRef, {
        uid: identity.uid,
        mobileE164: identity.phoneNumber,
        mobileVerified: true,
        fullName: null,
        email: null,
        status: 'ACTIVE',
        profileCompleted: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    })

    return parseGlobalUser(await getDoc(userRef))
  }

  async updateProfile(uid: string, profile: GlobalProfileInput): Promise<GlobalUser> {
    const userRef = doc(this.database, 'users', uid)
    await updateDoc(userRef, {
      fullName: profile.fullName,
      email: profile.email,
      profileCompleted: true,
      updatedAt: serverTimestamp(),
    })
    return parseGlobalUser(await getDoc(userRef))
  }
}
