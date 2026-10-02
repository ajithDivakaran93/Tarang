import { onAuthStateChanged, signOut, type Auth, type Unsubscribe, type User } from 'firebase/auth'
import { auth } from '@/lib/firebase'

export interface AuthSessionService {
  subscribe(listener: (user: User | null) => void): Unsubscribe
  logout(): Promise<void>
}

export class FirebaseAuthSessionService implements AuthSessionService {
  constructor(private readonly firebaseAuth: Auth = auth) {}

  subscribe(listener: (user: User | null) => void): Unsubscribe {
    return onAuthStateChanged(this.firebaseAuth, listener)
  }

  logout(): Promise<void> {
    return signOut(this.firebaseAuth)
  }
}
