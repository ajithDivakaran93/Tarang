import type { User } from 'firebase/auth'

export interface AdminAuthorizationService {
  isAdmin(user: User): Promise<boolean>
}

export class FirebaseClaimAdminAuthorizationService implements AdminAuthorizationService {
  async isAdmin(user: User) {
    const token = await user.getIdTokenResult()
    return token.claims.admin === true
  }
}
