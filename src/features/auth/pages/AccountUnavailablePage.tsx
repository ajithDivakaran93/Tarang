import { Navigate } from 'react-router-dom'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { Panel } from '@/shared/ui/Panel'
import { useAuth } from '../hooks/useAuth'
import { AuthExperienceLayout } from '../components/AuthExperienceLayout'
import { SessionLoading } from '../components/SessionLoading'

export function AccountUnavailablePage() {
  const { session, logout } = useAuth()
  if (session.status === 'AUTH_LOADING' || session.status === 'GLOBAL_USER_LOADING') return <SessionLoading />
  if (session.status === 'UNAUTHENTICATED') return <Navigate to="/auth" replace />
  if (session.status === 'AUTHENTICATED') return <Navigate to="/participant" replace />
  if (session.status === 'PROFILE_INCOMPLETE') return <Navigate to="/profile" replace />
  if (session.status === 'ERROR') return <p role="alert">{session.message}</p>

  return (
    <AuthExperienceLayout eyebrow="Account status" title="Your account is currently unavailable" description="Access to the Tarang participant workspace is paused for this account.">
      <Panel className="p-5 sm:p-7">
        <Alert tone="info">No appeal or support workflow has been defined yet. Signing out will safely end this session.</Alert>
        <Button type="button" variant="secondary" onClick={() => void logout()} className="mt-6 w-full">Sign out</Button>
      </Panel>
    </AuthExperienceLayout>
  )
}
