import { useToast } from '@/shared/ui/toastContext'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'
import { Panel } from '@/shared/ui/Panel'
import { TarangIdConfiguration } from '../components/TarangIdConfiguration'
import { TestEditionAccessPanel } from '../components/TestEditionAccessPanel'
import { EditionForm } from '../components/EditionForm'
import { EditionStatusBadge } from '../components/EditionStatusBadge'
import { formatEditionStatus } from '../components/editionStatusPresentation'
import { EditionValidationError } from '../services/EditionService'
import { getNextEditionStatus } from '../services/editionLifecycle'
import { editionService } from '../services/editionServiceInstance'
import type { Edition, EditionInput, EditionUpdateInput } from '../types/edition'
import type { EditionValidationErrors } from '../services/editionValidation'

export function EditionEditPage() {
  const notify = useToast()
  const { editionId = '' } = useParams()
  const [edition, setEdition] = useState<Edition | null>(null)
  const [state, setState] = useState<'LOADING' | 'READY' | 'NOT_FOUND' | 'ERROR'>('LOADING')
  const [isSaving, setIsSaving] = useState(false)
  const [errors, setErrors] = useState<EditionValidationErrors>({})
  const [submitError, setSubmitError] = useState('')

  useEffect(() => {
    let active = true
    void editionService.getById(editionId)
      .then((item) => { if (active) { setEdition(item); setState(item ? 'READY' : 'NOT_FOUND') } })
      .catch(() => active && setState('ERROR'))
    return () => { active = false }
  }, [editionId])

  async function save(input: EditionInput | EditionUpdateInput) {
    setIsSaving(true); setErrors({}); setSubmitError('')
    try { setEdition(await editionService.update(editionId, input as EditionUpdateInput)); notify('success', 'Edition details saved.') }
    catch (error) {
      if (error instanceof EditionValidationError) setErrors(error.fields)
      else setSubmitError(error instanceof Error ? error.message : 'Unable to save edition.')
    } finally { setIsSaving(false) }
  }

  async function transition() {
    if (!edition) return
    const next = getNextEditionStatus(edition.status)
    if (!next) return
    setIsSaving(true); setSubmitError('')
    try { setEdition(await editionService.transition(edition.id, edition.status, next)); notify('success', 'Edition status updated.') }
    catch (error) { setSubmitError(error instanceof Error ? error.message : 'Unable to update lifecycle status.') }
    finally { setIsSaving(false) }
  }

  if (state === 'LOADING') return <Panel className="p-8"><LoadingIndicator label="Loading edition" /></Panel>
  if (state === 'NOT_FOUND') return <Alert tone="info">Edition not found.</Alert>
  if (state === 'ERROR' || !edition) return <Alert tone="error">Unable to load this edition.</Alert>

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><Link to="/admin/editions" className="text-sm font-semibold text-primary">← Editions</Link><h1 className="mt-3 text-3xl font-bold tracking-tight text-text-primary">{edition.name}</h1><p className="mt-2 font-mono text-xs text-text-secondary">{edition.code}</p></div><div className="flex flex-wrap items-center gap-3"><EditionStatusBadge status={edition.status} /><Link to={`/admin/registrations?edition=${encodeURIComponent(edition.id)}`} className="inline-flex min-h-11 items-center rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-primary">Registrations</Link><Link to={`/admin/editions/${edition.id}/company-requests`} className="inline-flex min-h-11 items-center rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-primary">Company Requests</Link><Link to={`/admin/editions/${edition.id}/company-accounts`} className="inline-flex min-h-11 items-center rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-primary">Company Accounts</Link><Link to={`/admin/editions/${edition.id}/events`} className="inline-flex min-h-11 items-center rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-primary">Manage events</Link></div></header>
      <LifecyclePanel edition={edition} isSaving={isSaving} onConfirm={transition} />
      {edition.isTest && <TestEditionAccessPanel key={edition.id} editionId={edition.id} />}
      <TarangIdConfiguration key={edition.id + ':' + edition.status} editionId={edition.id} />
      <EditionForm key={`${edition.id}-${edition.updatedAt.toISOString()}`} edition={edition} isSaving={isSaving} errors={errors} submitError={submitError} onSubmit={save} />
    </div>
  )
}

function LifecyclePanel({ edition, isSaving, onConfirm }: { edition: Edition; isSaving: boolean; onConfirm(): Promise<void> }) {
  const [confirming, setConfirming] = useState(false)
  const next = getNextEditionStatus(edition.status)
  return (
    <Panel className="border-primary/20 p-5 sm:p-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Lifecycle control</p><p className="mt-2 text-sm text-text-secondary">Status changes are manual, forward-only and independent of configured dates.</p></div>
        {next && !confirming && <Button variant="secondary" onClick={() => setConfirming(true)}>Move to {formatEditionStatus(next)}</Button>}
        {!next && <span className="text-sm font-semibold text-text-secondary">Final lifecycle state</span>}
      </div>
      {confirming && next && <div className="mt-5 rounded-xl border border-accent/60 bg-accent/10 p-4"><p className="font-semibold text-text-primary">Confirm transition to {formatEditionStatus(next)}?</p><p className="mt-1 text-sm text-text-secondary">Ordinary admin UI cannot reverse this action.</p><div className="mt-4 flex flex-wrap gap-3"><Button isLoading={isSaving} loadingLabel="Updating status" onClick={() => void onConfirm().then(() => setConfirming(false))}>Confirm transition</Button><Button variant="ghost" disabled={isSaving} onClick={() => setConfirming(false)}>Cancel</Button></div></div>}
    </Panel>
  )
}
