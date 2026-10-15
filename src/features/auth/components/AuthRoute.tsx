import type { ReactNode } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { getAuthRouteRedirect } from '../routing/sessionRedirect'
import { SessionLoading } from './SessionLoading'

export function AuthRoute({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const [searchParams] = useSearchParams()

  if (session.status === 'AUTH_LOADING' || session.status === 'GLOBAL_USER_LOADING') return <SessionLoading />
  if (session.status === 'ERROR') return <p role="alert">{session.message}</p>

  const redirect = getAuthRouteRedirect(session, searchParams.get('returnTo'))
  return redirect ? <Navigate to={redirect} replace /> : children
}
