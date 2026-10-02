import type { GlobalProfileInput, GlobalUser, VerifiedAuthIdentity } from '../types/globalUser'

export interface GlobalUserRepository {
  resolveOrCreate(identity: VerifiedAuthIdentity): Promise<GlobalUser>
  updateProfile(uid: string, profile: GlobalProfileInput): Promise<GlobalUser>
}
