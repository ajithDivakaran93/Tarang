import { useToast } from '@/shared/ui/toastContext'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'
import { Panel } from '@/shared/ui/Panel'
import { StatusBadge } from '@/shared/ui/StatusBadge'
import { CompanyForm } from '../components/CompanyForm'
import { CompanyValidationError, DuplicateCompanyError } from '../services/CompanyService'
import { companyService } from '../services/companyServiceInstance'
import type { CompanyValidationErrors } from '../services/companyValidation'
import type { Company, CompanyInput, CompanyStatus } from '../types/company'

export function CompanyEditPage() {
  const notify = useToast()
  const { companyId = '' } = useParams()
  const [company, setCompany] = useState<Company | null>(null)
  const [state, setState] = useState<'LOADING' | 'READY' | 'NOT_FOUND' | 'ERROR'>('LOADING')
  const [isSaving, setIsSaving] = useState(false)
  const [confirmingStatus, setConfirmingStatus] = useState(false)
  const [errors, setErrors] = useState<CompanyValidationErrors>({})
  const [submitError, setSubmitError] = useState('')

  useEffect(() => {
    let active = true
    void companyService.getById(companyId).then((item) => { if (active) { setCompany(item); setState(item ? 'READY' : 'NOT_FOUND') } }).catch(() => active && setState('ERROR'))
    return () => { active = false }
  }, [companyId])

  async function save(input: CompanyInput) {
    setIsSaving(true); setErrors({}); setSubmitError('')
    try { setCompany(await companyService.update(companyId, input)); notify('success', 'Company details saved.') }
    catch (error) {
      if (error instanceof CompanyValidationError) setErrors(error.fields)
      else if (error instanceof DuplicateCompanyError) setErrors({ name: error.message })
      else setSubmitError(error instanceof Error ? error.message : 'Unable to save company.')
    } finally { setIsSaving(false) }
  }

  async function changeStatus(status: CompanyStatus) {
    setIsSaving(true); setSubmitError('')
    try { setCompany(await companyService.setStatus(companyId, status)); setConfirmingStatus(false); notify('success', 'Company status updated.') }
    catch (error) { setSubmitError(error instanceof Error ? error.message : 'Unable to change company status.') }
    finally { setIsSaving(false) }
  }

  if (state === 'LOADING') return <Panel className="p-8"><LoadingIndicator label="Loading company" /></Panel>
  if (state === 'NOT_FOUND') return <Alert tone="info">Company not found.</Alert>
  if (state === 'ERROR' || !company) return <Alert tone="error">Unable to load this company.</Alert>
  const nextStatus: CompanyStatus = company.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'

  return <div className="space-y-6"><header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><Link to="/admin/companies" className="text-sm font-semibold text-primary">← Company Master</Link><h1 className="mt-3 text-3xl font-bold tracking-tight text-text-primary">{company.name}</h1></div><StatusBadge tone={company.status === 'ACTIVE' ? 'success' : 'neutral'}>{company.status === 'ACTIVE' ? 'Active' : 'Inactive'}</StatusBadge></header><Panel className="p-5 sm:p-6"><div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-semibold text-text-primary">Directory availability</p><p className="mt-1 text-sm text-text-secondary">Inactive companies remain stored but are hidden from non-admin selection reads.</p></div>{!confirmingStatus && <Button variant="secondary" onClick={() => setConfirmingStatus(true)}>{nextStatus === 'INACTIVE' ? 'Deactivate' : 'Activate'} company</Button>}</div>{confirmingStatus && <div className="mt-5 rounded-xl border border-accent/60 bg-accent/10 p-4"><p className="font-semibold text-text-primary">Confirm {nextStatus === 'INACTIVE' ? 'deactivation' : 'activation'}?</p><p className="mt-1 text-sm text-text-secondary">The record will not be deleted.</p><div className="mt-4 flex gap-3"><Button variant={nextStatus === 'INACTIVE' ? 'danger' : 'primary'} isLoading={isSaving} onClick={() => void changeStatus(nextStatus)}>Confirm</Button><Button variant="ghost" disabled={isSaving} onClick={() => setConfirmingStatus(false)}>Cancel</Button></div></div>}</Panel><CompanyForm key={`${company.id}-${company.updatedAt.toISOString()}`} company={company} isSaving={isSaving} errors={errors} submitError={submitError} onSubmit={save} /></div>
}
