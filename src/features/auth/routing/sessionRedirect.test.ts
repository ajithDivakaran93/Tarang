import { Timestamp } from 'firebase/firestore'
import type { User } from 'firebase/auth'
import { describe, expect, it } from 'vitest'
import type { GlobalUser } from '../types/globalUser'
import type { AuthSessionState } from '../types/session'
import {
  getAuthRouteRedirect,
  getProfileRouteRedirect,
  getProtectedRouteRedirect,
  getSafeAuthReturnPath,
} from './sessionRedirect'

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
  it('preserves only validated edition registration return paths', () => {
    const returnTo = '/editions/edition-a/register'
    expect(getSafeAuthReturnPath(returnTo)).toBe(returnTo)
    expect(getAuthRouteRedirect(session('AUTHENTICATED'), returnTo)).toBe(returnTo)
    expect(getAuthRouteRedirect(session('PROFILE_INCOMPLETE'), returnTo)).toBe(`/profile?returnTo=${encodeURIComponent(returnTo)}`)
    expect(getProfileRouteRedirect(session('AUTHENTICATED'), returnTo)).toBe(returnTo)
  })
  it('preserves a validated event registration path through login and profile completion', () => {
    const returnTo = '/editions/edition-a/events/event-a/register'
    expect(getSafeAuthReturnPath(returnTo)).toBe(returnTo)
    expect(getAuthRouteRedirect(session('AUTHENTICATED'), returnTo)).toBe(returnTo)
    expect(getAuthRouteRedirect(session('PROFILE_INCOMPLETE'), returnTo)).toBe(`/profile?returnTo=${encodeURIComponent(returnTo)}`)
  })
  it('preserves only strong local company invitation paths', () => {
    const returnTo = `/company/invitations/${'a'.repeat(43)}`
    expect(getSafeAuthReturnPath(returnTo)).toBe(returnTo)
    expect(getAuthRouteRedirect(session('AUTHENTICATED'), returnTo)).toBe(returnTo)
    expect(getSafeAuthReturnPath('/company/invitations/short')).toBeNull()
    expect(getSafeAuthReturnPath(`${returnTo}?next=https://evil.example`)).toBeNull()
  })
  it('preserves only allowlisted Company Portal destinations', () => {
    expect(getSafeAuthReturnPath('/company')).toBe('/company')
    expect(getSafeAuthReturnPath('/company/editions/edition-a')).toBe('/company/editions/edition-a')
    expect(getSafeAuthReturnPath('/company/editions/edition-a/onboarding')).toBe('/company/editions/edition-a/onboarding')
    expect(getSafeAuthReturnPath('/company/editions/%2F/onboarding')).toBeNull()
    expect(getSafeAuthReturnPath('/company/editions/edition-a?next=https://evil.example')).toBeNull()
    expect(getSafeAuthReturnPath('/company/arbitrary')).toBeNull()
  })
  it.each([
    'https://evil.example/path',
    '//evil.example/path',
    '/participant',
    '/editions/edition-a',
    '/editions/../register',
    '/editions/%2F/register',
    '/editions/%20/register',
    '/editions/%ZZ/register',
    '/editions/edition-a/register?next=https://evil.example',
    '/editions/edition-a/register#continue',
    '/editions/edition-a/events/event-a/register?next=/admin',
    '/editions/edition-a/events/%2F/register',
  ])('rejects unsafe authentication return target %s', (returnTo) => {
    expect(getSafeAuthReturnPath(returnTo)).toBeNull()
    expect(getAuthRouteRedirect(session('AUTHENTICATED'), returnTo)).toBe('/participant')
  })
  it.each(['SUSPENDED', 'DEACTIVATED'] as const)('blocks %s accounts', (status) => {
    const unavailable: AuthSessionState = { status: 'ACCOUNT_UNAVAILABLE', firebaseUser, globalUser: { ...baseUser, status } }
    expect(getProtectedRouteRedirect(unavailable)).toBe('/account-unavailable')
  })
})
