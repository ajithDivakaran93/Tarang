import type { AuthSessionState } from '../types/session'

export function getProtectedRouteRedirect(session: AuthSessionState): string | null {
  if (session.status === 'UNAUTHENTICATED') return '/auth'
  if (session.status === 'PROFILE_INCOMPLETE') return '/profile'
  if (session.status === 'ACCOUNT_UNAVAILABLE') return '/account-unavailable'
  if (session.status === 'AUTHENTICATED') return null
  return null
}

export function getAuthRouteRedirect(session: AuthSessionState): string | null {
  if (session.status === 'PROFILE_INCOMPLETE') return '/profile'
  if (session.status === 'ACCOUNT_UNAVAILABLE') return '/account-unavailable'
  if (session.status === 'AUTHENTICATED') return '/participant'
  return null
}
