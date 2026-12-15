import { Link } from 'react-router-dom'
import { Panel } from '@/shared/ui/Panel'

export function AdminHomePage() {
  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Tarang administration</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-text-primary sm:text-4xl">Festival administration</h1>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-text-secondary sm:text-base">Manage festival editions, registration records and the global company directory.</p>
      </header>
      <div className="grid gap-4 md:grid-cols-2">
        <AdminAreaCard to="/admin/editions" eyebrow="Recurring festivals" title="Edition management" description="Create editions, maintain dates and branding, and move each edition through its explicit lifecycle." />
        <AdminAreaCard to="/admin/registrations" eyebrow="Edition operations" title="Registration management" description="Review participant and group entries, payment status, private rosters and export registration reports." />
        <AdminAreaCard to="/admin/companies" eyebrow="Global directory" title="Company Master" description="Maintain canonical company records, prevent obvious duplicates, and control active availability." />
      </div>
    </div>
  )
}

function AdminAreaCard({ to, eyebrow, title, description }: { to: string; eyebrow: string; title: string; description: string }) {
  return (
    <Panel className="p-6 sm:p-7">
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">{eyebrow}</p>
      <h2 className="mt-3 text-xl font-bold text-text-primary">{title}</h2>
      <p className="mt-2 text-sm leading-6 text-text-secondary">{description}</p>
      <Link to={to} className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-text-on-primary transition-colors hover:bg-primary-hover">Open area</Link>
    </Panel>
  )
}
