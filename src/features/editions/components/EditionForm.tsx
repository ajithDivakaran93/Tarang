import { ToastFeedback } from '@/shared/ui/ToastFeedback'
import { useState, type FormEvent } from 'react'
import { Button } from '@/shared/ui/Button'
import { FormField } from '@/shared/ui/FormField'
import { Panel } from '@/shared/ui/Panel'
import { TextInput } from '@/shared/ui/TextInput'
import { DEFAULT_EDITION_FEATURE_FLAGS, type Edition, type EditionInput, type EditionUpdateInput } from '../types/edition'
import { normalizeEditionCode, type EditionValidationErrors } from '../services/editionValidation'

interface EditionFormProps {
  edition?: Edition
  isSaving: boolean
  errors: EditionValidationErrors
  submitError?: string
  onSubmit(input: EditionInput | EditionUpdateInput): Promise<void>
}

function toLocalInput(date: Date | null | undefined) {
  if (!date) return ''
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

function fromLocalInput(value: string) {
  return value ? new Date(value) : null
}

export function EditionForm({ edition, isSaving, errors, submitError, onSubmit }: EditionFormProps) {
  const [name, setName] = useState(edition?.name ?? '')
  const [code, setCode] = useState(edition?.code ?? '')
  const [seasonLabel, setSeasonLabel] = useState(edition?.seasonLabel ?? '')
  const [startDate, setStartDate] = useState(toLocalInput(edition?.startDate))
  const [endDate, setEndDate] = useState(toLocalInput(edition?.endDate))
  const [registrationOpenAt, setRegistrationOpenAt] = useState(toLocalInput(edition?.registrationOpenAt))
  const [registrationCloseAt, setRegistrationCloseAt] = useState(toLocalInput(edition?.registrationCloseAt))
  const [isTest, setIsTest] = useState(edition?.isTest === true)
  const [isPublic, setIsPublic] = useState(edition?.isPublic ?? false)
  const [isFeatured, setIsFeatured] = useState(edition?.isFeatured ?? false)
  const [brandingTitle, setBrandingTitle] = useState(edition?.branding.title ?? '')
  const [brandingSubtitle, setBrandingSubtitle] = useState(edition?.branding.subtitle ?? '')
  const [brandingLogoUrl, setBrandingLogoUrl] = useState(edition?.branding.logoUrl ?? '')
  const [featureFlags, setFeatureFlags] = useState(edition?.featureFlags ?? DEFAULT_EDITION_FEATURE_FLAGS)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const shared = {
      name,
      seasonLabel,
      startDate: fromLocalInput(startDate),
      endDate: fromLocalInput(endDate),
      registrationOpenAt: fromLocalInput(registrationOpenAt),
      registrationCloseAt: fromLocalInput(registrationCloseAt),
      isTest,
      isPublic: isTest ? false : isPublic,
      isFeatured: isTest ? false : isFeatured,
      branding: { title: brandingTitle, subtitle: brandingSubtitle, logoUrl: brandingLogoUrl },
      featureFlags,
    }
    await onSubmit(edition ? shared : { ...shared, code: normalizeEditionCode(code) })
  }

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-6" noValidate>
      {submitError && <ToastFeedback tone="error" message={submitError} />}
      <Panel className="p-5 sm:p-7">
        <h2 className="text-lg font-bold text-text-primary">Edition identity</h2>
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <FormField htmlFor="edition-name" label="Edition name" error={errors.name}>
            <TextInput id="edition-name" value={name} maxLength={120} onChange={(event) => setName(event.target.value)} hasError={Boolean(errors.name)} />
          </FormField>
          <FormField htmlFor="edition-code" label="Edition code" error={errors.code} hint={edition ? 'The stable URL-safe code cannot be changed after creation.' : 'Lowercase letters, numbers and hyphens.'}>
            <TextInput id="edition-code" value={code} maxLength={50} disabled={Boolean(edition)} onChange={(event) => setCode(normalizeEditionCode(event.target.value))} hasError={Boolean(errors.code)} />
          </FormField>
          <FormField htmlFor="season-label" label="Season label" optional error={errors.seasonLabel}>
            <TextInput id="season-label" value={seasonLabel} maxLength={80} onChange={(event) => setSeasonLabel(event.target.value)} hasError={Boolean(errors.seasonLabel)} placeholder="For example, Season 4" />
          </FormField>
        </div>
      </Panel>

      <Panel className="p-5 sm:p-7">
        <h2 className="text-lg font-bold text-text-primary">Schedule</h2>
        <p className="mt-1 text-sm text-text-secondary">Dates do not change lifecycle status automatically.</p>
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <DateField id="start-date" label="Festival starts" value={startDate} onChange={setStartDate} error={errors.startDate} />
          <DateField id="end-date" label="Festival ends" value={endDate} onChange={setEndDate} error={errors.endDate} />
          <DateField id="registration-open" label="Registration opens" value={registrationOpenAt} onChange={setRegistrationOpenAt} error={errors.registrationOpenAt} />
          <DateField id="registration-close" label="Registration closes" value={registrationCloseAt} onChange={setRegistrationCloseAt} error={errors.registrationCloseAt} />
        </div>
      </Panel>

      <Panel className="p-5 sm:p-7">
        <h2 className="text-lg font-bold text-text-primary">Visibility and branding</h2>
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <FormField htmlFor="branding-title" label="Branding title" optional error={errors.brandingTitle}><TextInput id="branding-title" value={brandingTitle} maxLength={120} onChange={(event) => setBrandingTitle(event.target.value)} hasError={Boolean(errors.brandingTitle)} /></FormField>
          <FormField htmlFor="branding-subtitle" label="Branding subtitle" optional error={errors.brandingSubtitle}><TextInput id="branding-subtitle" value={brandingSubtitle} maxLength={180} onChange={(event) => setBrandingSubtitle(event.target.value)} hasError={Boolean(errors.brandingSubtitle)} /></FormField>
          <div className="md:col-span-2"><FormField htmlFor="branding-logo-url" label="Edition logo URL" optional error={errors.brandingLogoUrl}><TextInput id="branding-logo-url" type="url" value={brandingLogoUrl} maxLength={500} onChange={(event) => setBrandingLogoUrl(event.target.value)} hasError={Boolean(errors.brandingLogoUrl)} placeholder="https://…" /></FormField></div>
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {!edition && <Toggle label="Test edition" description="Private edition for authorized testers only. Cannot be changed after creation." checked={isTest} onChange={setIsTest} />}
          {isTest && <p className="text-sm text-text-secondary">Test edition — public and featured visibility are disabled.</p>}
          {!isTest && <Toggle label="Publicly visible" description="Allows public reads of this edition document." checked={isPublic} onChange={setIsPublic} />}
          {!isTest && <Toggle label="Featured edition" description="Marks the edition for future featured presentation." checked={isFeatured} onChange={setIsFeatured} />}
        </div>
      </Panel>

      <Panel className="p-5 sm:p-7">
        <h2 className="text-lg font-bold text-text-primary">Feature flags</h2>
        <p className="mt-1 text-sm text-text-secondary">Flags configure availability only; they do not implement the underlying future workflows.</p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {(Object.keys(featureFlags) as Array<keyof typeof featureFlags>).map((key) => (
            <Toggle key={key} label={featureFlagLabels[key]} checked={featureFlags[key]} onChange={(checked) => setFeatureFlags((current) => ({ ...current, [key]: checked }))} />
          ))}
        </div>
      </Panel>

      <div className="flex justify-end"><Button type="submit" isLoading={isSaving} loadingLabel="Saving edition">{edition ? 'Save changes' : 'Create edition'}</Button></div>
    </form>
  )
}

const featureFlagLabels = {
  companyPortal: 'Company portal',
  submissions: 'Submissions',
  whatsapp: 'WhatsApp',
  certificates: 'Certificates',
  publicLeaderboard: 'Public leaderboard',
  qr: 'QR support',
}

function DateField({ id, label, value, onChange, error }: { id: string; label: string; value: string; onChange(value: string): void; error?: string }) {
  return <FormField htmlFor={id} label={label} optional error={error}><TextInput id={id} type="datetime-local" value={value} onChange={(event) => onChange(event.target.value)} hasError={Boolean(error)} /></FormField>
}

function Toggle({ label, description, checked, onChange }: { label: string; description?: string; checked: boolean; onChange(value: boolean): void }) {
  return (
    <label className="flex min-h-14 cursor-pointer items-start gap-3 rounded-xl border border-border bg-surface px-4 py-3 hover:border-primary/40">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="mt-1 h-5 w-5 accent-primary" />
      <span><span className="block text-sm font-semibold text-text-primary">{label}</span>{description && <span className="mt-0.5 block text-xs leading-5 text-text-secondary">{description}</span>}</span>
    </label>
  )
}
