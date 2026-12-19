import { useToast } from '@/shared/ui/toastContext'
import { ToastFeedback } from '@/shared/ui/ToastFeedback'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { companyService } from '@/features/company/services/companyServiceInstance'
import type { Company } from '@/features/company/types/company'
import { Button } from '@/shared/ui/Button'
import { Alert } from '@/shared/ui/Alert'
import { Panel } from '@/shared/ui/Panel'
import { companyPortalService } from '../services/companyPortalServiceInstance'

export function CompanyOnboardingPage() {
  const notify = useToast()
  const { editionId = '' } = useParams(); const [companies, setCompanies] = useState<Company[]>([]); const [companyId, setCompanyId] = useState(''); const [state, setState] = useState<'LOADING' | 'READY' | 'SAVING' | 'DONE'>('LOADING'); const [error, setError] = useState(''); const [actionError,setActionError]=useState('')
  useEffect(() => { void companyService.list().then((items) => { setCompanies(items.filter((item) => item.status === 'ACTIVE')); setState('READY') }).catch(() => { setError('Active companies could not be loaded.'); setState('READY') }) }, [])
  async function submit() { if (!companyId) { setActionError('Select your Company Master record.'); return } setState('SAVING'); setActionError(''); try { await companyPortalService.requestAccount(editionId, companyId); setState('DONE'); notify('success', 'Company access request submitted.') } catch { setActionError('Access could not be requested. Confirm your edition membership uses this company.'); setState('READY') } }
  return <div className="mx-auto max-w-3xl space-y-6"><Link className="font-semibold text-primary" to="/company">← Company Portal</Link><header><p className="text-xs font-bold uppercase tracking-[0.2em] text-action">Company onboarding</p><h1 className="mt-2 text-4xl font-bold text-primary">Request verified access</h1><p className="mt-3 text-text-secondary">Choose the canonical Company Master record already attached to your edition membership. Approval never comes from a client-writable profile flag.</p></header><Panel className="p-6 sm:p-8">{state === 'DONE' ? <Alert tone="info">A Tarang administrator must approve the Company Account before any HR operation becomes available.</Alert> : <><label className="text-sm font-semibold" htmlFor="company-account-company">Company</label><select id="company-account-company" disabled={state === 'LOADING' || state === 'SAVING'} value={companyId} onChange={(event) => setCompanyId(event.target.value)} className="mt-2 min-h-12 w-full rounded-xl border border-border bg-surface px-4"><option value="">Select an active company</option>{companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}</select>{error && <div className="mt-4"><Alert tone="error">{error}</Alert></div>}{actionError && <ToastFeedback tone="error" message={actionError} />}<Button className="mt-6 w-full sm:w-auto" isLoading={state === 'SAVING'} onClick={() => void submit()}>Submit for admin verification</Button></>}</Panel></div>
}
