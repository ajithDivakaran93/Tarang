import { Link, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { TarangLogo } from '@/shared/brand/TarangLogo'
import { Button } from '@/shared/ui/Button'
import { AdminEditionNav } from './AdminEditionNav'

const links = [
  { to: '/admin', label: 'Overview', end: true },
  { to: '/admin/editions', label: 'Editions' },
  { to: '/admin/registrations', label: 'Registrations' },
  { to: '/admin/companies', label: 'Companies' },
]

export function AdminLayout() {
  const { logout } = useAuth()
  const location = useLocation()
  const scopedRegistration = location.pathname === '/admin/registrations' && Boolean(new URLSearchParams(location.search).get('edition'))
  return (
    <div className="admin-workspace min-w-0 space-y-4 sm:space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-public-deep p-3 text-white sm:px-5">
        <a href="#admin-content" className="sr-only focus:not-sr-only focus:rounded-lg focus:bg-white focus:p-3 focus:text-primary">Skip to content</a>
        <div className="flex min-w-0 items-center gap-3">
          <TarangLogo surface="dark" className="w-24 shrink-0 sm:w-32" imageClassName="max-h-10" />
          <span className="border-l border-white/25 pl-3 text-sm font-bold">Admin workspace</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link className="inline-flex min-h-11 items-center rounded-lg border border-white/25 px-3 text-sm font-semibold hover:bg-white/10" to="/participant">Participant portal</Link>
          <Button variant="ghost" className="text-white hover:bg-white/10 hover:text-white" onClick={() => void logout()}>Sign out</Button>
        </div>
      </header>
      <div className="grid min-w-0 gap-4 lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-6">
        <aside className="min-w-0">
          <nav aria-label="Admin navigation" className="grid grid-cols-2 gap-1 rounded-2xl border border-border bg-surface p-2 sm:grid-cols-4 lg:sticky lg:top-4 lg:grid-cols-1">
            {links.map((link) => {
              const active = scopedRegistration ? link.to === '/admin/editions' : location.pathname === link.to || (!link.end && location.pathname.startsWith(link.to + '/'))
              return <Link key={link.to} to={link.to} aria-current={active ? 'page' : undefined}
                className={ `flex min-h-12 items-center justify-center rounded-xl px-2 py-2 text-center text-sm font-semibold transition-colors lg:justify-start lg:px-3 ${active ? 'bg-primary text-text-on-primary' : 'text-text-secondary hover:bg-background hover:text-text-primary'}`}>
                {link.label}
              </Link>
            })}
          </nav>
        </aside>
        <section id="admin-content" className="min-w-0 space-y-4 sm:space-y-6" tabIndex={-1}>
          <AdminEditionNav />
          <Outlet />
        </section>
      </div>
    </div>
  )
}
