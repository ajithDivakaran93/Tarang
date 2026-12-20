import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert } from '@/shared/ui/Alert'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'
import { Panel } from '@/shared/ui/Panel'
import { EditionStatusBadge } from '../components/EditionStatusBadge'
import { editionService } from '../services/editionServiceInstance'
import type { Edition } from '../types/edition'

export function EditionListPage() {
  const [editions, setEditions] = useState<Edition[]>([])
  const [state, setState] = useState<'LOADING' | 'READY' | 'ERROR'>('LOADING')

  useEffect(() => {
    let active = true
    void editionService.list()
      .then((items) => { if (active) { setEditions(items); setState('READY') } })
      .catch(() => active && setState('ERROR'))
    return () => { active = false }
  }, [])

  return (
    <div className="space-y-6">
      <PageHeader />
      {state === 'LOADING' && <Panel className="p-8"><LoadingIndicator label="Loading editions" /></Panel>}
      {state === 'ERROR' && <Alert tone="error">Unable to load editions. Confirm your admin authorization and Firebase connection.</Alert>}
      {state === 'READY' && editions.length === 0 && <EmptyState />}
      {state === 'READY' && editions.length > 0 && (
        <Panel className="overflow-hidden">
          <div className="overflow-x-auto">
            <table role="table" className="admin-responsive-table w-full min-w-[0] text-left text-sm">
              <thead role="rowgroup" className="border-b border-border bg-background/70 text-xs uppercase tracking-wide text-text-secondary">
                <tr role="row"><th role="columnheader" scope="col" className="px-5 py-4">Edition</th><th role="columnheader" scope="col" className="px-5 py-4">Status</th><th role="columnheader" scope="col" className="px-5 py-4">Festival dates</th><th role="columnheader" scope="col" className="px-5 py-4">Visibility</th><th role="columnheader" scope="col" className="px-5 py-4 text-right">Action</th></tr>
              </thead>
              <tbody role="rowgroup" className="divide-y divide-border">
                {editions.map((edition) => (
                  <tr role="row" key={edition.id} className="bg-surface transition-colors hover:bg-background/60">
                    <td role="cell" data-label="Edition" className="px-5 py-4"><p className="font-semibold text-text-primary">{edition.name}</p><p className="mt-1 font-mono text-xs text-text-secondary">{edition.code}</p></td>
                    <td role="cell" data-label="Status" className="px-5 py-4"><EditionStatusBadge status={edition.status} /></td>
                    <td role="cell" data-label="Festival dates" className="px-5 py-4 text-text-secondary">{formatRange(edition.startDate, edition.endDate)}</td>
                    <td role="cell" data-label="Visibility" className="px-5 py-4 text-text-secondary">{edition.isPublic ? 'Public' : 'Private'}{edition.isFeatured ? ' · Featured' : ''}</td>
                    <td role="cell" data-label="Action" className="px-5 py-4 text-right"><Link to={`/admin/editions/${edition.id}`} className="inline-flex min-h-11 items-center rounded-lg px-3 font-semibold text-primary hover:bg-background">Manage</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  )
}

function PageHeader() {
  return <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Recurring festivals</p><h1 className="mt-2 text-3xl font-bold tracking-tight text-text-primary">Editions</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-text-secondary">Each edition has independent configuration and an explicit lifecycle.</p></div><Link to="/admin/editions/new" className="inline-flex min-h-12 items-center justify-center rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-text-on-primary hover:bg-primary-hover">Create edition</Link></header>
}

function EmptyState() {
  return <Panel className="p-8 text-center sm:p-12"><p className="text-lg font-bold text-text-primary">No editions yet</p><p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-text-secondary">Create the first durable Tarang edition. No participant membership or Tarang ID will be generated.</p></Panel>
}

function formatRange(start: Date | null, end: Date | null) {
  if (!start && !end) return 'Not scheduled'
  const format = (date: Date) => new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(date)
  if (start && end) return `${format(start)} – ${format(end)}`
  return start ? `From ${format(start)}` : `Until ${format(end as Date)}`
}
