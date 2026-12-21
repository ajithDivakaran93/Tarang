import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { TarangLogo } from '@/shared/brand/TarangLogo'
import { PageContainer } from '@/shared/ui/PageContainer'

const navLinkClass = ({ isActive }: { isActive: boolean }) => `inline-flex min-h-11 items-center rounded-xl px-4 py-2 text-sm font-bold transition-colors ${isActive ? 'bg-white/10 text-white' : 'text-white/70 hover:bg-white/10 hover:text-white'}`

export function SiteHeader() {
  const { session, logout } = useAuth()
  const location = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const canVisitWorkspace = session.status === 'AUTHENTICATED'
  const isParticipantJourney = /^\/participant(?:\/|$)/.test(location.pathname) || /^\/editions\/[^/]+\/(?:events|register)(?:\/|$)/.test(location.pathname)

  const isWorkspace = isParticipantJourney || /^\/(?:company|events)(?:\/|$)/.test(location.pathname)

  useEffect(() => { setMenuOpen(false); setAccountOpen(false) }, [location.pathname, location.search])

  return (
    <header className={`${isParticipantJourney ? 'relative md:sticky md:top-0' : 'sticky top-0'} z-50 border-b border-white/10 bg-public-deep/95 text-white backdrop-blur-xl`}>
      <a href="#main-content" className="sr-only z-[60] rounded-lg bg-white px-4 py-3 font-bold text-public-purple focus:not-sr-only focus:absolute focus:left-4 focus:top-4">Skip to content</a>
      <PageContainer width={isWorkspace ? 'workspace' : 'standard'} className={`flex items-center justify-between gap-4 ${(isParticipantJourney || location.pathname === '/') ? 'min-h-16 py-2' : 'min-h-20 py-3'}`}>
        <Link to="/" aria-label="Tarang home" className="shrink-0 rounded-lg focus-visible:outline-offset-4">
          <TarangLogo surface="dark" className="w-28 sm:w-40" imageClassName="max-h-12" />
        </Link>

        <nav aria-label="Primary navigation" className="hidden items-center gap-1 lg:flex">
          <NavLink to="/" end className={navLinkClass}>Home</NavLink>
          <NavLink to="/events" className={navLinkClass}>Explore Events</NavLink>
          <NavLink to="/editions" className={navLinkClass}>Editions</NavLink>
          {canVisitWorkspace ? (
            <><NavLink to="/participant" className={navLinkClass}>My Dashboard</NavLink><NavLink to="/company" className={navLinkClass}>Company Portal</NavLink></>
          ) : (
            <NavLink to="/auth" className="ml-2 inline-flex min-h-11 items-center rounded-xl bg-action px-5 py-2 text-sm font-bold text-white transition-colors hover:bg-action-hover">Sign in</NavLink>
          )}
        </nav>

        {session.status === 'AUTHENTICATED' && <div className="relative ml-auto">
          <button type="button" aria-expanded={accountOpen} aria-controls="account-panel" onClick={() => { setAccountOpen(open => !open); setMenuOpen(false) }} className="min-h-11 rounded-xl border border-white/20 px-3 text-sm font-bold hover:bg-white/10">Account</button>
          {accountOpen && <section id="account-panel" aria-label="My account" className="absolute right-0 top-full mt-2 w-64 max-w-[80vw] space-y-2 rounded-xl border border-border bg-surface p-4 text-text-primary shadow-panel">
            <h2 className="font-bold text-primary">My profile</h2>
            <p className="break-words text-sm">{session.globalUser.fullName}</p>
            <p className="break-words text-sm">{session.globalUser.mobileE164}</p>
            <p className="break-all text-sm">{session.globalUser.email ?? 'Email not provided'}</p>
            <button type="button" className="min-h-11 w-full rounded-lg border border-border text-sm font-bold text-primary" onClick={() => void logout()}>Sign out</button>
          </section>}
        </div>}
        <button
          type="button"
          aria-expanded={menuOpen}
          aria-controls="mobile-navigation"
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          onClick={() => { setMenuOpen((open) => !open); setAccountOpen(false) }}
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white transition-colors hover:bg-white/20 lg:hidden"
        >
          <span aria-hidden="true" className="grid gap-1.5">
            <span className={`block h-0.5 w-5 bg-current transition-transform ${menuOpen ? 'translate-y-2 rotate-45' : ''}`} />
            <span className={`block h-0.5 w-5 bg-current transition-opacity ${menuOpen ? 'opacity-0' : ''}`} />
            <span className={`block h-0.5 w-5 bg-current transition-transform ${menuOpen ? '-translate-y-2 -rotate-45' : ''}`} />
          </span>
        </button>
      </PageContainer>

      <nav id="mobile-navigation" aria-label="Mobile navigation" hidden={!menuOpen} className="border-t border-white/10 px-4 py-4 lg:hidden">
        <div className="mx-auto grid max-w-7xl gap-2">
          <NavLink to="/" end className={navLinkClass}>Home</NavLink>
          <NavLink to="/events" className={navLinkClass}>Explore Events</NavLink>
          <NavLink to="/editions" className={navLinkClass}>Editions</NavLink>
          {canVisitWorkspace && <NavLink to="/company" className={navLinkClass}>Company Portal</NavLink>}
          <NavLink to={canVisitWorkspace ? '/participant' : '/auth'} className={({ isActive }) => `${navLinkClass({ isActive })} bg-action text-white hover:bg-action-hover`}>
            {canVisitWorkspace ? 'My Dashboard' : 'Sign in'}
          </NavLink>
        </div>
      </nav>
    </header>
  )
}
