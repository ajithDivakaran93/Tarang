import { AppRoutes } from './router'
import { AuthProvider } from '@/features/auth/context/AuthProvider'

export function App() {
  return <AuthProvider><AppRoutes /></AuthProvider>
}
