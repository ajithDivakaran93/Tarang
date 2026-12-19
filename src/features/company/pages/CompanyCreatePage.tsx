import { useToast } from '@/shared/ui/toastContext'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CompanyForm } from '../components/CompanyForm'
import { CompanyValidationError, DuplicateCompanyError } from '../services/CompanyService'
import { companyService } from '../services/companyServiceInstance'
import type { CompanyValidationErrors } from '../services/companyValidation'
import type { CompanyInput } from '../types/company'

export function CompanyCreatePage() {
  const notify = useToast()
  const navigate = useNavigate()
  const [isSaving, setIsSaving] = useState(false)
  const [errors, setErrors] = useState<CompanyValidationErrors>({})
  const [submitError, setSubmitError] = useState('')

  async function create(input: CompanyInput) {
    setIsSaving(true); setErrors({}); setSubmitError('')
    try { const company = await companyService.create(input); notify('success', 'Company created.'); navigate(`/admin/companies/${company.id}`, { replace: true }) }
    catch (error) {
      if (error instanceof CompanyValidationError) setErrors(error.fields)
      else if (error instanceof DuplicateCompanyError) setErrors({ name: error.message })
      else setSubmitError(error instanceof Error ? error.message : 'Unable to create company.')
    } finally { setIsSaving(false) }
  }

  return <div className="space-y-6"><header><Link to="/admin/companies" className="text-sm font-semibold text-primary">← Company Master</Link><h1 className="mt-3 text-3xl font-bold tracking-tight text-text-primary">Add company</h1><p className="mt-2 text-sm text-text-secondary">Names are normalized for exact duplicate comparison.</p></header><CompanyForm isSaving={isSaving} errors={errors} submitError={submitError} onSubmit={create} /></div>
}
