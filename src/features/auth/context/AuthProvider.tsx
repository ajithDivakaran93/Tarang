import type { Gender } from '../types/gender'
import { claimMyHrRegistrations } from '../services/hrClaimService'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { FirestoreGlobalUserRepository } from '../repositories/FirestoreGlobalUserRepository'
import { FirebaseAuthSessionService, type AuthSessionService } from '../services/authSessionService'
import { GlobalUserService, hasCompleteProfile, type GlobalUserServiceContract } from '../services/globalUserService'
import type { AuthSessionState } from '../types/session'
import { AuthContext } from './AuthContext'

interface AuthProviderProps {
  children: ReactNode
  sessionService?: AuthSessionService
  globalUserService?: GlobalUserServiceContract
  claimHrEntries?: () => Promise<unknown>
}

const defaultSessionService = new FirebaseAuthSessionService()
const defaultGlobalUserService = new GlobalUserService(new FirestoreGlobalUserRepository())

export function AuthProvider({
  children,
  sessionService = defaultSessionService,
  globalUserService = defaultGlobalUserService,
  claimHrEntries = claimMyHrRegistrations,
}: AuthProviderProps) {
  const [session, setSession] = useState<AuthSessionState>({ status: 'AUTH_LOADING' })

  useEffect(() => {
    let active = true
    let generation=0
    const unsubscribe = sessionService.subscribe((firebaseUser) => {
      if (!active) return
      const current=++generation
      if (!firebaseUser) {
        setSession({ status: 'UNAUTHENTICATED' })
        return
      }

      setSession({ status: 'GLOBAL_USER_LOADING', firebaseUser })
      void globalUserService
        .resolve({ uid: firebaseUser.uid, phoneNumber: firebaseUser.phoneNumber })
        .then(async (globalUser) => {
          if (!active||current!==generation) return
          if (globalUser.status !== 'ACTIVE') {
            setSession({ status: 'ACCOUNT_UNAVAILABLE', firebaseUser, globalUser })
          } else if (!hasCompleteProfile(globalUser)) {
            setSession({ status: 'PROFILE_INCOMPLETE', firebaseUser, globalUser })
          } else {
            await claimHrEntries().catch(()=>undefined)
            if(active&&current===generation)setSession({ status: 'AUTHENTICATED', firebaseUser, globalUser })
          }
        })
        .catch((error: unknown) => {
          if (active&&current===generation) {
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
  }, [globalUserService, sessionService, claimHrEntries])

  const value = useMemo(
    () => ({
      session,
      logout: () => sessionService.logout(),
      completeProfile: async (fullName: string, email: string, gender: Gender) => {
        if (session.status !== 'PROFILE_INCOMPLETE') throw new Error('Profile completion is not available.')
        const globalUser = await globalUserService.completeProfile(session.firebaseUser.uid, fullName, email, gender)
        await claimHrEntries().catch(()=>undefined)
        setSession(current=>current.status==='PROFILE_INCOMPLETE'&&current.firebaseUser.uid===session.firebaseUser.uid?{ status: 'AUTHENTICATED', firebaseUser: session.firebaseUser, globalUser }:current)
        return globalUser
      },
    }),
    [globalUserService, session, sessionService, claimHrEntries],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
