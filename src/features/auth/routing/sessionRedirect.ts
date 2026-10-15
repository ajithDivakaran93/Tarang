import type { AuthSessionState } from '../types/session'

const registrationReturnPath = /^\/editions\/([^/?#]+)\/register$/

function decodeValidEditionId(encodedEditionId: string) {
  try {
    const editionId = decodeURIComponent(encodedEditionId)
    if (
      !editionId
      || editionId.length > 128
      || editionId === '.'
      || editionId === '..'
      || /[/\s]/.test(editionId)
    ) return null
    return editionId
  } catch {
    return null
  }
}

export function getSafeAuthReturnPath(value: string | null | undefined) {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return null
  try {
    const url = new URL(value, 'https://tarang.invalid')
    if (
      url.origin !== 'https://tarang.invalid'
      || url.search
      || url.hash
      || !registrationReturnPath.test(url.pathname)
    ) return null
    const match = url.pathname.match(registrationReturnPath)
    const editionId = match ? decodeValidEditionId(match[1]) : null
    return editionId ? `/editions/${encodeURIComponent(editionId)}/register` : null
  } catch {
    return null
  }
}

export function authPathFor(returnTo: string) {
  return `/auth?returnTo=${encodeURIComponent(returnTo)}`
}

export function profilePathFor(returnTo: string) {
  return `/profile?returnTo=${encodeURIComponent(returnTo)}`
}

export function getProtectedRouteRedirect(session: AuthSessionState): string | null {
  if (session.status === 'UNAUTHENTICATED') return '/auth'
  if (session.status === 'PROFILE_INCOMPLETE') return '/profile'
  if (session.status === 'ACCOUNT_UNAVAILABLE') return '/account-unavailable'
  if (session.status === 'AUTHENTICATED') return null
  return null
}

export function getAuthRouteRedirect(
  session: AuthSessionState,
  requestedReturnPath?: string | null,
): string | null {
  const returnTo = getSafeAuthReturnPath(requestedReturnPath)
  if (session.status === 'PROFILE_INCOMPLETE') return returnTo ? profilePathFor(returnTo) : '/profile'
  if (session.status === 'ACCOUNT_UNAVAILABLE') return '/account-unavailable'
  if (session.status === 'AUTHENTICATED') return returnTo ?? '/participant'
  return null
}

export function getProfileRouteRedirect(
  session: AuthSessionState,
  requestedReturnPath?: string | null,
): string | null {
  const returnTo = getSafeAuthReturnPath(requestedReturnPath)
  if (session.status === 'UNAUTHENTICATED') return returnTo ? authPathFor(returnTo) : '/auth'
  if (session.status === 'ACCOUNT_UNAVAILABLE') return '/account-unavailable'
  if (session.status === 'AUTHENTICATED') return returnTo ?? '/participant'
  return null
}
