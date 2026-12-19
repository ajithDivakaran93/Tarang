import { ToastFeedback } from '@/shared/ui/ToastFeedback'
import { useState, type FormEvent } from 'react'
import { Button } from '@/shared/ui/Button'
import { FormField } from '@/shared/ui/FormField'
import { Panel } from '@/shared/ui/Panel'
import { TextInput } from '@/shared/ui/TextInput'
import type { Company, CompanyInput } from '../types/company'
import type { CompanyValidationErrors } from '../services/companyValidation'

export function CompanyForm({ company, isSaving, errors, submitError, onSubmit }: { company?: Company; isSaving: boolean; errors: CompanyValidationErrors; submitError?: string; onSubmit(input: CompanyInput): Promise<void> }) {
  const [name, setName] = useState(company?.name ?? '')
  const [shortName, setShortName] = useState(company?.shortName ?? '')
  const [website, setWebsite] = useState(company?.website ?? '')

  async function submit(event: FormEvent) {
    event.preventDefault()
    await onSubmit({ name, shortName, website })
  }

  return (
    <form onSubmit={(event) => void submit(event)} noValidate>
      <Panel className="p-5 sm:p-7">
        <h2 className="text-lg font-bold text-text-primary">Company details</h2>
        <p className="mt-1 text-sm text-text-secondary">Company Master is global and contains no edition participation or portal authorization.</p>
        {submitError && <ToastFeedback tone="error" message={submitError} />}
        <div className="mt-6 grid gap-5 md:grid-cols-2">
          <div className="md:col-span-2"><FormField htmlFor="company-name" label="Company name" error={errors.name}><TextInput id="company-name" value={name} maxLength={120} onChange={(event) => setName(event.target.value)} hasError={Boolean(errors.name)} /></FormField></div>
          <FormField htmlFor="company-short-name" label="Short name" optional error={errors.shortName}><TextInput id="company-short-name" value={shortName} maxLength={40} onChange={(event) => setShortName(event.target.value)} hasError={Boolean(errors.shortName)} /></FormField>
          <FormField htmlFor="company-website" label="Website" optional error={errors.website}><TextInput id="company-website" type="url" value={website} maxLength={300} onChange={(event) => setWebsite(event.target.value)} hasError={Boolean(errors.website)} placeholder="https://…" /></FormField>
        </div>
      </Panel>
      <div className="mt-6 flex justify-end"><Button type="submit" isLoading={isSaving} loadingLabel="Saving company">{company ? 'Save changes' : 'Create company'}</Button></div>
    </form>
  )
}
