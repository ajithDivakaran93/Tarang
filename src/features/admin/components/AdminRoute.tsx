import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { SessionLoading } from '@/features/auth/components/SessionLoading'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { Panel } from '@/shared/ui/Panel'
import { FirebaseClaimAdminAuthorizationService, type AdminAuthorizationService } from '../services/adminAuthorization'

const defaultAuthorizationService = new FirebaseClaimAdminAuthorizationService()

export function AdminRoute({ children, authorizationService = defaultAuthorizationService }: { children: ReactNode; authorizationService?: AdminAuthorizationService }) {
  const { session, logout } = useAuth()
  const [state, setState] = useState<'LOADING' | 'ALLOWED' | 'DENIED' | 'ERROR'>('LOADING')

  useEffect(() => {
    let active = true
    if (session.status !== 'AUTHENTICATED') return
    void authorizationService.isAdmin(session.firebaseUser)
      .then((allowed) => active && setState(allowed ? 'ALLOWED' : 'DENIED'))
      .catch(() => active && setState('ERROR'))
    return () => { active = false }
  }, [authorizationService, session])

  if (session.status !== 'AUTHENTICATED' || state === 'LOADING') return <SessionLoading />
  if (state === 'ALLOWED') return children

  return (
    <Panel className="mx-auto max-w-2xl p-7 sm:p-9">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Administration</p>
      <h1 className="mt-3 text-3xl font-bold tracking-tight text-text-primary">Admin access unavailable</h1>
      <Alert tone={state === 'ERROR' ? 'error' : 'info'} className="mt-6">
        {state === 'ERROR'
          ? 'Tarang could not verify your admin authorization. Please try again.'
          : 'Your authenticated account does not have the required admin authorization.'}
      </Alert>
      <p className="mt-5 text-sm leading-6 text-text-secondary">Admin access is currently granted through a server-issued Firebase custom claim. It is not stored on your global user profile.</p>
      <div className="mt-7 flex flex-wrap gap-3">
        <Link to="/participant" className="inline-flex min-h-12 items-center rounded-xl border border-border bg-surface px-5 py-3 text-sm font-semibold text-primary">Return to workspace</Link>
        <Button variant="ghost" onClick={() => void logout()}>Sign out</Button>
      </div>
    </Panel>
  )
}
