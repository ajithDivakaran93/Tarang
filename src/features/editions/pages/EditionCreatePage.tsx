import { useToast } from '@/shared/ui/toastContext'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { EditionForm } from '../components/EditionForm'
import { EditionValidationError } from '../services/EditionService'
import { editionService } from '../services/editionServiceInstance'
import type { EditionInput, EditionUpdateInput } from '../types/edition'
import type { EditionValidationErrors } from '../services/editionValidation'

export function EditionCreatePage() {
  const notify = useToast()
  const navigate = useNavigate()
  const [isSaving, setIsSaving] = useState(false)
  const [errors, setErrors] = useState<EditionValidationErrors>({})
  const [submitError, setSubmitError] = useState('')

  async function create(input: EditionInput | EditionUpdateInput) {
    setIsSaving(true); setErrors({}); setSubmitError('')
    try {
      const edition = await editionService.create(input as EditionInput)
      notify('success', 'Edition created.')
      navigate(`/admin/editions/${edition.id}`, { replace: true })
    } catch (error) {
      if (error instanceof EditionValidationError) setErrors(error.fields)
      else setSubmitError(error instanceof Error ? error.message : 'Unable to create edition.')
    } finally { setIsSaving(false) }
  }

  return <div className="space-y-6"><header><Link to="/admin/editions" className="text-sm font-semibold text-primary">← Editions</Link><h1 className="mt-3 text-3xl font-bold tracking-tight text-text-primary">Create edition</h1><p className="mt-2 text-sm text-text-secondary">The edition starts in Draft. Lifecycle changes are separate explicit actions.</p></header><EditionForm isSaving={isSaving} errors={errors} submitError={submitError} onSubmit={create} /></div>
}
