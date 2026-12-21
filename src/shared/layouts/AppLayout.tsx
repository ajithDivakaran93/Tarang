import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { SiteFooter } from '@/features/public/components/SiteFooter'
import { SiteHeader } from '@/features/public/components/SiteHeader'
import { PageContainer } from '@/shared/ui/PageContainer'

const immersivePaths = ['/auth', '/profile', '/account-unavailable']

export function AppLayout() {
  const location = useLocation()
  const isImmersive = immersivePaths.some((path) => location.pathname.startsWith(path))
  const isHome = location.pathname === '/'
  const isParticipantJourney = /^\/participant(?:\/|$)/.test(location.pathname) || /^\/editions\/[^/]+\/(?:events|register)(?:\/|$)/.test(location.pathname)

  const isCompanyWorkspace = /^\/company(?:\/|$)/.test(location.pathname)
  const isPublicExplorer = /^\/events(?:\/|$)/.test(location.pathname)
  const isWorkspace = isParticipantJourney || isCompanyWorkspace || isPublicExplorer

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
  }, [location.pathname])

  if (isImmersive) return <Outlet />
  if (/^\/admin(?:\/|$)/.test(location.pathname)) return <main id="main-content" className="min-h-screen bg-background text-text-primary"><PageContainer width="workspace" className="py-3 sm:py-5 lg:py-6"><Outlet /></PageContainer></main>

  return (
    <div className="min-h-screen bg-background text-text-primary">
      <SiteHeader />
      <main id="main-content">{isHome ? <Outlet /> : <PageContainer width={isWorkspace ? 'workspace' : 'standard'} className={isWorkspace ? 'app-workspace py-4 sm:py-6 lg:py-8' : 'py-8 sm:py-12 lg:py-16'}><Outlet /></PageContainer>}</main>
      <SiteFooter />
    </div>
  )
}
