import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { getProtectedRouteRedirect } from '../routing/sessionRedirect'
import { SessionLoading } from './SessionLoading'

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { session } = useAuth()

  if (session.status === 'AUTH_LOADING' || session.status === 'GLOBAL_USER_LOADING') return <SessionLoading />
  if (session.status === 'ERROR') return <p role="alert">{session.message}</p>

  const redirect = getProtectedRouteRedirect(session)
  return redirect ? <Navigate to={redirect} replace /> : children
}
