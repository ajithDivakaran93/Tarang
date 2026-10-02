import type { User } from 'firebase/auth'
import type { GlobalUser } from './globalUser'

export type AuthSessionState =
  | { status: 'AUTH_LOADING' }
  | { status: 'UNAUTHENTICATED' }
  | { status: 'GLOBAL_USER_LOADING'; firebaseUser: User }
  | { status: 'PROFILE_INCOMPLETE'; firebaseUser: User; globalUser: GlobalUser }
  | { status: 'AUTHENTICATED'; firebaseUser: User; globalUser: GlobalUser }
  | { status: 'ACCOUNT_UNAVAILABLE'; firebaseUser: User; globalUser: GlobalUser }
  | { status: 'ERROR'; message: string }
