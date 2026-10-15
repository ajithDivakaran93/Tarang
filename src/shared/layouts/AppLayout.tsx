import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { TarangLogo } from '@/shared/brand/TarangLogo'
import { PageContainer } from '@/shared/ui/PageContainer'

const immersivePaths = ['/auth', '/profile', '/account-unavailable']

export function AppLayout() {
  const { session } = useAuth()
  const location = useLocation()
  const isImmersive = immersivePaths.some((path) => location.pathname.startsWith(path))

  if (isImmersive) return <Outlet />

  const canVisitWorkspace = session.status === 'AUTHENTICATED'

  return (
    <div className="min-h-screen bg-background text-text-primary">
      <header className="border-b border-border bg-surface/95 backdrop-blur-sm">
        <PageContainer className="flex min-h-20 items-center justify-between gap-5 py-3">
          <NavLink to="/" aria-label="Tarang home" className="shrink-0 rounded-lg">
            <TarangLogo className="w-28 sm:w-48" />
          </NavLink>
          <nav aria-label="Primary navigation" className="flex items-center gap-2 text-sm font-semibold">
            <NavLink to="/" end className={({ isActive }) => `hidden min-h-11 rounded-lg px-3 py-3 transition-colors sm:inline-flex ${isActive ? 'bg-primary/8 text-primary' : 'text-text-secondary hover:bg-background hover:text-text-primary'}`}>Home</NavLink>
            <NavLink to="/editions" className={({ isActive }) => `min-h-11 rounded-lg px-3 py-3 transition-colors ${isActive ? 'bg-primary/8 text-primary' : 'text-text-secondary hover:bg-background hover:text-text-primary'}`}>Editions</NavLink>
            {canVisitWorkspace ? (
              <NavLink to="/participant" className={({ isActive }) => `min-h-11 rounded-lg px-3 py-3 transition-colors ${isActive ? 'bg-primary text-text-on-primary' : 'text-primary hover:bg-primary/8'}`}>Workspace</NavLink>
            ) : (
              <NavLink to="/auth" className="min-h-11 rounded-lg bg-primary px-4 py-3 text-text-on-primary transition-colors hover:bg-primary-hover">Sign in</NavLink>
            )}
          </nav>
        </PageContainer>
      </header>
      <main><PageContainer className="py-7 sm:py-10 lg:py-12"><Outlet /></PageContainer></main>
    </div>
  )
}
