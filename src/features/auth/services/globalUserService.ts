import type { GlobalUserRepository } from '../repositories/GlobalUserRepository'
import type { GlobalProfileInput, GlobalUser, VerifiedAuthIdentity } from '../types/globalUser'

export const MAX_FULL_NAME_LENGTH = 100
export const MAX_EMAIL_LENGTH = 254

export interface GlobalUserServiceContract {
  resolve(identity: VerifiedAuthIdentity): Promise<GlobalUser>
  completeProfile(uid: string, fullName: string, email: string): Promise<GlobalUser>
}

export function normalizeProfileInput(fullName: string, email: string): GlobalProfileInput {
  const normalizedName = fullName.trim().replace(/\s+/g, ' ')
  const normalizedEmail = email.trim().toLowerCase()

  if (!normalizedName) throw new Error('Enter your full name.')
  if (normalizedName.length > MAX_FULL_NAME_LENGTH) {
    throw new Error(`Full name must be ${MAX_FULL_NAME_LENGTH} characters or fewer.`)
  }
  if (normalizedEmail.length > MAX_EMAIL_LENGTH) {
    throw new Error(`Email must be ${MAX_EMAIL_LENGTH} characters or fewer.`)
  }
  if (normalizedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error('Enter a valid email address.')
  }

  return { fullName: normalizedName, email: normalizedEmail || null }
}

export class GlobalUserService implements GlobalUserServiceContract {
  constructor(private readonly repository: GlobalUserRepository) {}

  resolve(identity: VerifiedAuthIdentity): Promise<GlobalUser> {
    return this.repository.resolveOrCreate(identity)
  }

  completeProfile(uid: string, fullName: string, email: string): Promise<GlobalUser> {
    return this.repository.updateProfile(uid, normalizeProfileInput(fullName, email))
  }
}
