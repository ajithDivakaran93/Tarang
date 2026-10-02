import { Timestamp } from 'firebase/firestore'
import type { User } from 'firebase/auth'
import { describe, expect, it } from 'vitest'
import type { GlobalUser } from '../types/globalUser'
import type { AuthSessionState } from '../types/session'
import { getAuthRouteRedirect, getProtectedRouteRedirect } from './sessionRedirect'

const firebaseUser = { uid: 'user-a', phoneNumber: '+919876543210' } as User
const baseUser: GlobalUser = { uid: 'user-a', mobileE164: '+919876543210', mobileVerified: true, fullName: null, email: null, status: 'ACTIVE', profileCompleted: false, createdAt: Timestamp.now(), updatedAt: Timestamp.now() }

function session(status: 'PROFILE_INCOMPLETE' | 'AUTHENTICATED' | 'ACCOUNT_UNAVAILABLE'): AuthSessionState {
  return { status, firebaseUser, globalUser: { ...baseUser, profileCompleted: status === 'AUTHENTICATED', status: status === 'ACCOUNT_UNAVAILABLE' ? 'SUSPENDED' : 'ACTIVE' } }
}

describe('session redirects', () => {
  it('redirects unauthenticated protected access to login', () => {
    expect(getProtectedRouteRedirect({ status: 'UNAUTHENTICATED' })).toBe('/auth')
  })
  it('redirects incomplete profiles to completion', () => {
    expect(getProtectedRouteRedirect(session('PROFILE_INCOMPLETE'))).toBe('/profile')
    expect(getAuthRouteRedirect(session('PROFILE_INCOMPLETE'))).toBe('/profile')
  })
  it('sends completed profiles to the participant workspace', () => {
    expect(getProtectedRouteRedirect(session('AUTHENTICATED'))).toBeNull()
    expect(getAuthRouteRedirect(session('AUTHENTICATED'))).toBe('/participant')
  })
  it.each(['SUSPENDED', 'DEACTIVATED'] as const)('blocks %s accounts', (status) => {
    const unavailable: AuthSessionState = { status: 'ACCOUNT_UNAVAILABLE', firebaseUser, globalUser: { ...baseUser, status } }
    expect(getProtectedRouteRedirect(unavailable)).toBe('/account-unavailable')
  })
})
