import { NavLink, Outlet } from 'react-router-dom'
import { Panel } from '@/shared/ui/Panel'

const links = [
  { to: '/admin', label: 'Overview', end: true },
  { to: '/admin/editions', label: 'Editions' },
  { to: '/admin/registrations', label: 'Registrations' },
  { to: '/admin/companies', label: 'Company Master' },
]

export function AdminLayout() {
  return (
    <div className="grid gap-6 lg:grid-cols-[14rem_minmax(0,1fr)]">
      <aside>
        <Panel className="p-3 lg:sticky lg:top-6">
          <p className="px-3 pb-2 pt-3 text-xs font-bold uppercase tracking-[0.18em] text-text-secondary">Admin workspace</p>
          <nav aria-label="Admin navigation" className="flex gap-2 overflow-x-auto lg:flex-col">
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) => `min-h-11 shrink-0 rounded-lg px-3 py-3 text-sm font-semibold transition-colors ${isActive ? 'bg-primary text-text-on-primary' : 'text-text-secondary hover:bg-background hover:text-text-primary'}`}
              >
                {link.label}
              </NavLink>
            ))}
          </nav>
        </Panel>
      </aside>
      <div className="min-w-0"><Outlet /></div>
    </div>
  )
}
