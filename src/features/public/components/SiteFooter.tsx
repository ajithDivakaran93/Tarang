import { Link } from 'react-router-dom'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { TarangLogo } from '@/shared/brand/TarangLogo'
import { PageContainer } from '@/shared/ui/PageContainer'

export function SiteFooter() {
  const { session } = useAuth()
  const signedIn = session.status === 'AUTHENTICATED'
  return (
    <footer className="bg-public-deep text-white">
      <PageContainer className="flex flex-wrap items-center justify-between gap-5 border-t border-white/15 py-6 sm:py-8">
        <div>
          <TarangLogo surface="dark" className="w-32 sm:w-36" imageClassName="max-h-12" />
          <p className="mt-3 text-xs leading-5 text-white/70">All-Kerala Techies Arts Festival</p>
        </div>
        <nav aria-label="Footer navigation" className="flex flex-wrap gap-x-5 text-sm font-semibold text-white/75">
          <Link to="/events" className="inline-flex min-h-11 items-center hover:text-white">Explore events</Link>
          <Link to="/editions" className="inline-flex min-h-11 items-center hover:text-white">Editions</Link>
          <Link to={signedIn ? '/participant' : '/auth'} className="inline-flex min-h-11 items-center hover:text-white">{signedIn ? 'My dashboard' : 'Sign in'}</Link>
        </nav>
      </PageContainer>
    </footer>
  )
}
