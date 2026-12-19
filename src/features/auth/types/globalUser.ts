import type { Gender } from './gender'
import type { Timestamp } from 'firebase/firestore'

export type AccountStatus = 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED'

export interface GlobalUser {
  uid: string
  mobileE164: string
  mobileVerified: boolean
  fullName: string | null
  email: string | null
  gender?: Gender | null // absent on legacy profiles until the next completion
  status: AccountStatus
  profileCompleted: boolean
  createdAt: Timestamp
  updatedAt: Timestamp
}

export interface GlobalProfileInput {
  fullName: string
  email: string
  gender: Gender
}

export interface VerifiedAuthIdentity {
  uid: string
  phoneNumber: string | null
}
