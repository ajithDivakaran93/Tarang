import { useEffect, useRef } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { TarangLogo } from '@/shared/brand/TarangLogo'
import { Button } from '@/shared/ui/Button'
import { AdminEditionNav } from './AdminEditionNav'

const links = [
  { to: '/admin', label: 'Overview', end: true },
  { to: '/admin/editions', label: 'Editions' },
  { to: '/admin/companies', label: 'Companies' },
]

export function AdminLayout() {
  const { logout } = useAuth()
  const location = useLocation()
  const accountMenu = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    if (accountMenu.current) accountMenu.current.open = false
  }, [location.pathname, location.search])
  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      const menu = accountMenu.current
      if (menu?.open && event.target instanceof Node && !menu.contains(event.target)) menu.open = false
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [])
  return (
    <div className="admin-workspace min-w-0 space-y-3 sm:space-y-6">
      <header className="relative z-30 flex items-center justify-between gap-2 rounded-xl bg-public-deep p-2.5 text-white sm:gap-4 sm:px-5 xl:sticky xl:top-0">
        <a href="#admin-content" className="sr-only focus:not-sr-only focus:rounded-lg focus:bg-white focus:p-3 focus:text-primary">Skip to content</a>
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <TarangLogo surface="dark" className="w-20 shrink-0 sm:w-32" imageClassName="max-h-10" />
          <span className="border-l border-white/25 pl-2 text-sm font-bold sm:pl-3"><span className="sm:hidden">Admin</span><span className="hidden sm:inline">Admin workspace</span></span>
        </div>
        <details ref={accountMenu} className="relative shrink-0" onKeyDown={event => {
          if (event.key === 'Escape' && accountMenu.current?.open) {
            accountMenu.current.open = false
            accountMenu.current.querySelector('summary')?.focus()
          }
        }}>
          <summary className="flex min-h-11 cursor-pointer list-none items-center rounded-lg border border-white/25 px-3 text-sm font-semibold hover:bg-white/10 [&::-webkit-details-marker]:hidden">Account</summary>
          <div className="absolute right-0 top-full z-40 mt-2 w-48 max-w-[calc(100vw-2rem)] space-y-1 rounded-xl border border-border bg-surface p-2 text-text-primary shadow-panel">
            <Link className="flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-primary hover:bg-background" to="/participant">Participant portal</Link>
            <Button variant="ghost" className="w-full justify-start text-primary hover:bg-background" onClick={() => void logout()}>Sign out</Button>
          </div>
        </details>
      </header>
      <div className="grid min-w-0 gap-3 xl:grid-cols-[14rem_minmax(0,1fr)] xl:gap-6">
        <aside className="min-w-0"><div className="space-y-3 xl:sticky xl:top-24 xl:max-h-[calc(100dvh-7rem)] xl:overflow-y-auto xl:p-1">
          <nav aria-label="Admin navigation" className="grid grid-cols-3 gap-1 rounded-xl border border-border bg-surface p-1.5 xl:grid-cols-1 xl:p-3">
            {links.map((link) => {
              const active = location.pathname === link.to || (!link.end && location.pathname.startsWith(link.to + '/'))
              return <Link key={link.to} to={link.to} aria-current={active ? 'page' : undefined}
                className={ `flex min-h-11 items-center justify-center rounded-lg px-1 py-2 text-center text-sm font-semibold transition-colors xl:justify-start xl:px-4 ${active ? 'bg-primary text-text-on-primary' : 'text-text-secondary hover:bg-background hover:text-text-primary'}`}>
                {link.label}
              </Link>
            })}
          </nav>
          <AdminEditionNav />
          </div>
        </aside>
        <section id="admin-content" className="admin-content min-w-0 space-y-3 sm:space-y-6" tabIndex={-1}>
          <Outlet />
        </section>
      </div>
    </div>
  )
}
