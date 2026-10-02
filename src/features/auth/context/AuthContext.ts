import { createContext } from 'react'
import type { GlobalUser } from '../types/globalUser'
import type { AuthSessionState } from '../types/session'

export interface AuthContextValue {
  session: AuthSessionState
  logout(): Promise<void>
  completeProfile(fullName: string, email: string): Promise<GlobalUser>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
