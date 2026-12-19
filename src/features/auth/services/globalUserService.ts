import { isGender, type Gender } from '../types/gender'
import type { GlobalUserRepository } from '../repositories/GlobalUserRepository'
import type { GlobalProfileInput, GlobalUser, VerifiedAuthIdentity } from '../types/globalUser'

export const MAX_FULL_NAME_LENGTH = 100
export const MAX_EMAIL_LENGTH = 254

export interface GlobalUserServiceContract {
  resolve(identity: VerifiedAuthIdentity): Promise<GlobalUser>
  completeProfile(uid: string, fullName: string, email: string, gender: Gender): Promise<GlobalUser>
}

export function normalizeProfileInput(fullName: string, email: string, gender: Gender): GlobalProfileInput {
  const normalizedName = fullName.trim().replace(/\s+/g, ' ')
  const normalizedEmail = email.trim().toLowerCase()

  if (!normalizedName) throw new Error('Enter your full name.')
  if (normalizedName.length > MAX_FULL_NAME_LENGTH) {
    throw new Error(`Full name must be ${MAX_FULL_NAME_LENGTH} characters or fewer.`)
  }
  if (!normalizedEmail) throw new Error('Enter your email address.')
  if (normalizedEmail.length > MAX_EMAIL_LENGTH) {
    throw new Error(`Email must be ${MAX_EMAIL_LENGTH} characters or fewer.`)
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error('Enter a valid email address.')
  }

  if (!isGender(gender)) throw new Error('Select your gender or prefer not to say.')
  return { fullName: normalizedName, email: normalizedEmail, gender }
}

export class GlobalUserService implements GlobalUserServiceContract {
  constructor(private readonly repository: GlobalUserRepository) {}

  resolve(identity: VerifiedAuthIdentity): Promise<GlobalUser> {
    return this.repository.resolveOrCreate(identity)
  }

  completeProfile(uid: string, fullName: string, email: string, gender: Gender): Promise<GlobalUser> {
    return this.repository.updateProfile(uid, normalizeProfileInput(fullName, email, gender))
  }
}

export function hasCompleteProfile(user: GlobalUser): boolean {
  return user.profileCompleted === true && typeof user.email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.email) && isGender(user.gender)
}
