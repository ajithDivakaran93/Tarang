import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { SessionLoading } from './SessionLoading'

export function ProfileRoute({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  if (session.status === 'AUTH_LOADING' || session.status === 'GLOBAL_USER_LOADING') return <SessionLoading />
  if (session.status === 'UNAUTHENTICATED') return <Navigate to="/auth" replace />
  if (session.status === 'ACCOUNT_UNAVAILABLE') return <Navigate to="/account-unavailable" replace />
  if (session.status === 'AUTHENTICATED') return <Navigate to="/participant" replace />
  if (session.status === 'ERROR') return <p role="alert">{session.message}</p>
  return children
}
