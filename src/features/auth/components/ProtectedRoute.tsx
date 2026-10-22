import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { authPathFor, getProtectedRouteRedirect, getSafeAuthReturnPath, profilePathFor } from '../routing/sessionRedirect'
import { SessionLoading } from './SessionLoading'

export function ProtectedRoute({ children, preserveCurrentPath = false }: { children: ReactNode; preserveCurrentPath?: boolean }) {
  const { session } = useAuth()
  const location = useLocation()

  if (session.status === 'AUTH_LOADING' || session.status === 'GLOBAL_USER_LOADING') return <SessionLoading />
  if (session.status === 'ERROR') return <p role="alert">{session.message}</p>

  let redirect = getProtectedRouteRedirect(session)
  if (redirect && preserveCurrentPath) {
    const returnTo = getSafeAuthReturnPath(location.pathname)
    if (returnTo && redirect === '/auth') redirect = authPathFor(returnTo)
    if (returnTo && redirect === '/profile') redirect = profilePathFor(returnTo)
  }
  return redirect ? <Navigate to={redirect} replace /> : children
}
