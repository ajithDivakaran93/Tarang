import { NavLink, Outlet } from 'react-router-dom'

const navigation = [
  ['Public', '/'],
  ['Sign in', '/auth'],
  ['Participant', '/participant'],
  ['Company', '/company'],
  ['Volunteer', '/volunteer'],
  ['Judge / Coordinator', '/judge'],
  ['Admin', '/admin'],
] as const

export function AppLayout() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-6 py-5 lg:flex-row lg:items-center lg:justify-between">
          <NavLink to="/" className="text-xl font-bold tracking-tight text-brand-700">
            Tarang
          </NavLink>
          <nav aria-label="Primary navigation" className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {navigation.map(([label, path]) => (
              <NavLink
                key={path}
                to={path}
                end={path === '/'}
                className={({ isActive }) =>
                  isActive ? 'font-semibold text-brand-700' : 'text-slate-600 hover:text-slate-950'
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-6 py-12">
        <Outlet />
      </main>
    </div>
  )
}
