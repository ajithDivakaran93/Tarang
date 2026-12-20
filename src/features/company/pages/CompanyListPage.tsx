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
  const [state, setState] = useState<'LOADING' | 'READY' | 'ERROR'>('LOADING')
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return term ? companies.filter((company) => `${company.name} ${company.shortName ?? ''}`.toLowerCase().includes(term)) : companies
  }, [companies, search])

  useEffect(() => {
    let active = true
    void companyService.list().then((items) => { if (active) { setCompanies(items); setState('READY') } }).catch(() => active && setState('ERROR'))
    return () => { active = false }
  }, [revision])

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Global directory</p><h1 className="mt-2 text-3xl font-bold tracking-tight text-text-primary">Company Master</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-text-secondary">Canonical companies shared across future Tarang editions.</p></div><Link to="/admin/companies/new" className="inline-flex min-h-12 items-center justify-center rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-text-on-primary hover:bg-primary-hover">Add company</Link></header>
      <details className="rounded-xl border border-border bg-surface p-3"><summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-primary">Bulk import companies</summary><BulkCompanyImport onImported={() => setRevision((value) => value + 1)} /></details>
      {state === 'LOADING' && <Panel className="p-8"><LoadingIndicator label="Loading companies" /></Panel>}
      {state === 'ERROR' && <Alert tone="error">Unable to load Company Master. Confirm your admin authorization and Firebase connection.</Alert>}
      {state === 'READY' && companies.length === 0 && <Panel className="p-8 text-center sm:p-12"><p className="text-lg font-bold text-text-primary">No companies yet</p><p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-text-secondary">Add the first canonical company record. Participants cannot create Company Master records.</p></Panel>}
      {state === 'READY' && companies.length > 0 && <Panel className="overflow-hidden"><div className="border-b border-border p-4 sm:p-5"><label htmlFor="company-search" className="sr-only">Search companies</label><TextInput id="company-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search company name or short name" className="max-w-md" /></div><div className="overflow-x-auto"><table role="table" className="admin-responsive-table w-full min-w-[0] text-left text-sm"><thead role="rowgroup" className="border-b border-border bg-background/70 text-xs uppercase tracking-wide text-text-secondary"><tr role="row"><th role="columnheader" scope="col" className="px-5 py-4">Company</th><th role="columnheader" scope="col" className="px-5 py-4">Website</th><th role="columnheader" scope="col" className="px-5 py-4">Status</th><th role="columnheader" scope="col" className="px-5 py-4 text-right">Action</th></tr></thead><tbody role="rowgroup" className="divide-y divide-border">{filtered.map((company) => <tr role="row" key={company.id} className="bg-surface hover:bg-background/60"><td role="cell" data-label="Company" className="px-5 py-4"><p className="font-semibold text-text-primary">{company.name}</p>{company.shortName && <p className="mt-1 text-xs text-text-secondary">{company.shortName}</p>}</td><td role="cell" data-label="Website" className="px-5 py-4 text-text-secondary">{company.website ? <a href={company.website} target="_blank" rel="noreferrer" className="text-primary hover:underline">Visit website</a> : '—'}</td><td role="cell" data-label="Status" className="px-5 py-4"><StatusBadge tone={company.status === 'ACTIVE' ? 'success' : 'neutral'}>{company.status === 'ACTIVE' ? 'Active' : 'Inactive'}</StatusBadge></td><td role="cell" data-label="Action" className="px-5 py-4 text-right"><Link to={`/admin/companies/${company.id}`} className="inline-flex min-h-11 items-center rounded-lg px-3 font-semibold text-primary hover:bg-background">Manage</Link></td></tr>)}</tbody></table></div>{filtered.length === 0 && <p className="border-t border-border p-6 text-center text-sm text-text-secondary">No companies match “{search}”.</p>}</Panel>}
    </div>
  )
}
