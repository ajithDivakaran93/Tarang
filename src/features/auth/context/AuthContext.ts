import { createContext } from 'react'
import type { Gender } from '../types/gender'
import type { GlobalUser } from '../types/globalUser'
import type { AuthSessionState } from '../types/session'

export interface AuthContextValue {
  session: AuthSessionState
  logout(): Promise<void>
  completeProfile(fullName: string, email: string, gender: Gender): Promise<GlobalUser>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
