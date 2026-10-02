import type { Timestamp } from 'firebase/firestore'

export type AccountStatus = 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED'

export interface GlobalUser {
  uid: string
  mobileE164: string
  mobileVerified: boolean
  fullName: string | null
  email: string | null
  status: AccountStatus
  profileCompleted: boolean
  createdAt: Timestamp
  updatedAt: Timestamp
}

export interface GlobalProfileInput {
  fullName: string
  email: string | null
}

export interface VerifiedAuthIdentity {
  uid: string
  phoneNumber: string | null
}
