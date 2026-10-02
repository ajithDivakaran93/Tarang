import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { FirestoreGlobalUserRepository } from '../repositories/FirestoreGlobalUserRepository'
import { FirebaseAuthSessionService, type AuthSessionService } from '../services/authSessionService'
import { GlobalUserService, type GlobalUserServiceContract } from '../services/globalUserService'
import type { AuthSessionState } from '../types/session'
import { AuthContext } from './AuthContext'

interface AuthProviderProps {
  children: ReactNode
  sessionService?: AuthSessionService
  globalUserService?: GlobalUserServiceContract
}

const defaultSessionService = new FirebaseAuthSessionService()
const defaultGlobalUserService = new GlobalUserService(new FirestoreGlobalUserRepository())

export function AuthProvider({
  children,
  sessionService = defaultSessionService,
  globalUserService = defaultGlobalUserService,
}: AuthProviderProps) {
  const [session, setSession] = useState<AuthSessionState>({ status: 'AUTH_LOADING' })

  useEffect(() => {
    let active = true
    const unsubscribe = sessionService.subscribe((firebaseUser) => {
      if (!active) return
      if (!firebaseUser) {
        setSession({ status: 'UNAUTHENTICATED' })
        return
      }

      setSession({ status: 'GLOBAL_USER_LOADING', firebaseUser })
      void globalUserService
        .resolve({ uid: firebaseUser.uid, phoneNumber: firebaseUser.phoneNumber })
        .then((globalUser) => {
          if (!active) return
          if (globalUser.status !== 'ACTIVE') {
            setSession({ status: 'ACCOUNT_UNAVAILABLE', firebaseUser, globalUser })
          } else if (!globalUser.profileCompleted) {
            setSession({ status: 'PROFILE_INCOMPLETE', firebaseUser, globalUser })
          } else {
            setSession({ status: 'AUTHENTICATED', firebaseUser, globalUser })
          }
        })
        .catch((error: unknown) => {
          if (active) {
            setSession({
              status: 'ERROR',
              message: error instanceof Error ? error.message : 'Unable to load your Tarang profile.',
            })
          }
        })
    })

    return () => {
      active = false
      unsubscribe()
    }
  }, [globalUserService, sessionService])

  const value = useMemo(
    () => ({
      session,
      logout: () => sessionService.logout(),
      completeProfile: async (fullName: string, email: string) => {
        if (session.status !== 'PROFILE_INCOMPLETE') throw new Error('Profile completion is not available.')
        const globalUser = await globalUserService.completeProfile(session.firebaseUser.uid, fullName, email)
        setSession({ status: 'AUTHENTICATED', firebaseUser: session.firebaseUser, globalUser })
        return globalUser
      },
    }),
    [globalUserService, session, sessionService],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
