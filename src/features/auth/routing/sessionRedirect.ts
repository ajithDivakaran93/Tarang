import type { AuthSessionState } from '../types/session'

const editionRegistrationReturnPath = /^\/editions\/([^/?#]+)\/register$/
const eventRegistrationReturnPath = /^\/editions\/([^/?#]+)\/events\/([^/?#]+)\/register$/
const companyInvitationReturnPath = /^\/company\/invitations\/([A-Za-z0-9_-]{32,256})$/
const companyHomeReturnPath = /^\/company$/
const companyEditionReturnPath = /^\/company\/editions\/([^/?#]+)(\/onboarding)?$/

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
      || (
        !editionRegistrationReturnPath.test(url.pathname)
        && !eventRegistrationReturnPath.test(url.pathname)
        && !companyInvitationReturnPath.test(url.pathname)
        && !companyHomeReturnPath.test(url.pathname)
        && !companyEditionReturnPath.test(url.pathname)
      )
    ) return null
    if (companyHomeReturnPath.test(url.pathname)) return '/company'
    const invitationMatch = url.pathname.match(companyInvitationReturnPath)
    if (invitationMatch) return `/company/invitations/${invitationMatch[1]}`
    const companyEditionMatch = url.pathname.match(companyEditionReturnPath)
    if (companyEditionMatch) {
      const editionId = decodeValidEditionId(companyEditionMatch[1])
      return editionId
        ? `/company/editions/${encodeURIComponent(editionId)}${companyEditionMatch[2] ?? ''}`
        : null
    }
    const editionMatch = url.pathname.match(editionRegistrationReturnPath)
    if (editionMatch) {
      const editionId = decodeValidEditionId(editionMatch[1])
      return editionId ? `/editions/${encodeURIComponent(editionId)}/register` : null
    }
    const eventMatch = url.pathname.match(eventRegistrationReturnPath)
    const editionId = eventMatch ? decodeValidEditionId(eventMatch[1]) : null
    const eventId = eventMatch ? decodeValidEditionId(eventMatch[2]) : null
    return editionId && eventId
      ? `/editions/${encodeURIComponent(editionId)}/events/${encodeURIComponent(eventId)}/register`
      : null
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
