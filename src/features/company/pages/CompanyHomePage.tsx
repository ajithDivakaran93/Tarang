import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { discoverDashboardEditions } from '@/features/participant/services/dashboardEditionDiscovery'
import type { Edition } from '@/features/editions/types/edition'
import { Alert } from '@/shared/ui/Alert'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'
import { Panel } from '@/shared/ui/Panel'

export function CompanyHomePage() {
  const [editions, setEditions] = useState<Edition[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => { void discoverDashboardEditions().then((result) => setEditions(result.editions.filter((edition) => edition.featureFlags.companyPortal))).catch(() => setError('Company Portal editions could not be loaded.')) }, [])
  return <div className="space-y-7"><header><p className="text-xs font-bold uppercase tracking-[0.2em] text-action">Verified company access</p><h1 className="mt-2 text-4xl font-bold text-primary">Company Portal</h1><p className="mt-3 max-w-2xl text-text-secondary">Manage verified associates and prepare consolidated event-registration batches. Company access is separate from participant membership and requires Tarang admin approval.</p></header>{error && <Alert tone="error">{error}</Alert>}{editions === null && !error ? <LoadingIndicator label="Loading Company Portal editions" /> : editions?.length === 0 ? <Panel className="p-8"><h2 className="text-xl font-bold text-primary">No Company Portal edition is available</h2><p className="mt-2 text-text-secondary">An edition must explicitly enable Company Portal access.</p></Panel> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{editions?.map((edition) => <Panel key={edition.id} className="p-6"><p className="text-xs font-bold uppercase text-action">{edition.seasonLabel ?? 'Tarang edition'}</p><h2 className="mt-2 text-2xl font-bold text-primary">{edition.name}{edition.isTest?' (Test)':''}</h2><p className="mt-2 text-sm text-text-secondary">Status: {edition.status.replaceAll('_', ' ')}</p><div className="mt-5 flex flex-wrap gap-3"><Link className="inline-flex min-h-12 items-center rounded-xl bg-action px-5 py-3 text-sm font-semibold text-white" to={`/company/editions/${edition.id}`}>Open workspace</Link><Link className="inline-flex min-h-12 items-center rounded-xl border border-border px-5 py-3 text-sm font-semibold text-primary" to={`/company/editions/${edition.id}/onboarding`}>Request access</Link></div></Panel>)}</div>}</div>
}
