import { ToastProvider } from '@/shared/ui/ToastProvider'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { AppRoutes } from './router'
import { AuthProvider } from '@/features/auth/context/AuthProvider'

function AppWithNotifications() {
  const { session } = useAuth()
  const identity = 'firebaseUser' in session ? session.firebaseUser.uid : 'anonymous'
  return <ToastProvider key={identity}><AppRoutes /></ToastProvider>
}

export function App() {
  return <AuthProvider><AppWithNotifications /></AuthProvider>
}
