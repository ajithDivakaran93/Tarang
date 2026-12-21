import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert } from '@/shared/ui/Alert'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'
import { Panel } from '@/shared/ui/Panel'
import { StatusBadge } from '@/shared/ui/StatusBadge'
import { TextInput } from '@/shared/ui/TextInput'
import { BulkCompanyImport } from '../components/BulkCompanyImport'
import { companyService } from '../services/companyServiceInstance'
import type { Company } from '../types/company'

export function CompanyListPage() {
  const [companies, setCompanies] = useState<Company[]>([])
  const [revision, setRevision] = useState(0)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(0)
  const [state, setState] = useState<'LOADING' | 'READY' | 'ERROR'>('LOADING')
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return companies.filter(company => (!status || company.status === status) && `${company.name} ${company.shortName ?? ''}`.toLowerCase().includes(term))
  }, [companies, search, status])

  useEffect(() => {
    let active = true
    void companyService.list().then((items) => { if (active) { setCompanies(items); setState('READY') } }).catch(() => active && setState('ERROR'))
    return () => { active = false }
  }, [revision])

  return (
    <div className="space-y-3">
      <header className="flex flex-wrap items-center justify-between gap-2"><div><h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-text-primary">Company Master</h1><p className="mt-1 text-xs text-text-secondary">Shared across all editions.</p></div><Link to="/admin/companies/new" className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-text-on-primary hover:bg-primary-hover">Add company</Link></header>
      <details className="rounded-xl border border-border bg-surface px-3"><summary className="min-h-11 cursor-pointer py-2.5 text-sm font-semibold text-primary">Import companies</summary><BulkCompanyImport onImported={() => {setPage(0);setRevision(value => value + 1)}} /></details>
      {state === 'LOADING' && <Panel className="p-8"><LoadingIndicator label="Loading companies" /></Panel>}
      {state === 'ERROR' && <Alert tone="error">Unable to load Company Master. Confirm your admin authorization and Firebase connection.</Alert>}
      {state === 'READY' && companies.length === 0 && <Panel className="p-8 text-center sm:p-12"><p className="text-lg font-bold text-text-primary">No companies yet</p><p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-text-secondary">Add the first canonical company record. Participants cannot create Company Master records.</p></Panel>}
      {state === 'READY' && companies.length > 0 && <Panel className="overflow-hidden"><div className="flex flex-wrap items-center gap-2 border-b border-border p-3"><label htmlFor="company-search" className="sr-only">Search companies</label><TextInput id="company-search" type="search" value={search} onChange={(event) => {setSearch(event.target.value);setPage(0)}} placeholder="Search companies" className="flex-1 min-w-0" /><select aria-label="Company status" className="min-h-11 rounded-lg border border-border bg-surface px-2 text-sm" value={status} onChange={e => {setStatus(e.target.value);setPage(0)}}><option value="">All statuses</option><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select><p className="w-full text-xs text-text-secondary" aria-live="polite">{filtered.length} companies</p></div><div className="overflow-x-auto"><table role="table" className="admin-responsive-table admin-company-table w-full min-w-[0] text-left text-sm"><thead role="rowgroup" className="border-b border-border bg-background/70 text-xs uppercase tracking-wide text-text-secondary"><tr role="row"><th role="columnheader" scope="col" className="px-5 py-4">Company</th><th role="columnheader" scope="col" className="px-5 py-4">Website</th><th role="columnheader" scope="col" className="px-5 py-4">Status</th><th role="columnheader" scope="col" className="px-5 py-4 text-right">Action</th></tr></thead><tbody role="rowgroup" className="divide-y divide-border">{filtered.slice(page * 25, (page + 1) * 25).map((company) => <tr role="row" key={company.id} className="bg-surface hover:bg-background/60"><td role="cell" data-label="Company" className="px-5 py-4"><p className="font-semibold text-text-primary">{company.name}</p>{company.shortName && <p className="mt-1 text-xs text-text-secondary">{company.shortName}</p>}</td><td role="cell" data-label="Website" data-empty={!company.website || undefined} className="px-5 py-4 text-text-secondary">{company.website ? <a href={company.website} target="_blank" rel="noreferrer" className="text-primary hover:underline">Visit website</a> : '—'}</td><td role="cell" data-label="Status" className="px-5 py-4"><StatusBadge tone={company.status === 'ACTIVE' ? 'success' : 'neutral'}>{company.status === 'ACTIVE' ? 'Active' : 'Inactive'}</StatusBadge></td><td role="cell" data-label="Action" className="px-5 py-4 text-right"><Link to={`/admin/companies/${company.id}`} className="inline-flex min-h-11 items-center rounded-lg px-3 font-semibold text-primary hover:bg-background">Manage</Link></td></tr>)}</tbody></table></div>{filtered.length === 0 && <p className="border-t border-border p-6 text-center text-sm text-text-secondary">No companies match the selected filters.</p>}{filtered.length > 25 && <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border p-3"><button type="button" className="min-h-11 text-sm font-semibold text-primary disabled:opacity-50" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Previous</button><span className="text-xs">Page {page + 1} of {Math.ceil(filtered.length / 25)}</span><button type="button" className="min-h-11 text-sm font-semibold text-primary disabled:opacity-50" disabled={(page + 1) * 25 >= filtered.length} onClick={() => setPage(p => p + 1)}>Next</button></div>}</Panel>}
    </div>
  )
}
