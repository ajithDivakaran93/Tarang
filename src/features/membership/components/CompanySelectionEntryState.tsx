import { useToast } from '@/shared/ui/toastContext'
import { ToastFeedback } from '@/shared/ui/ToastFeedback'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import type { Company } from '@/features/company/types/company'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { FormField } from '@/shared/ui/FormField'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'
import { Panel } from '@/shared/ui/Panel'
import { StatusBadge } from '@/shared/ui/StatusBadge'
import { TextInput } from '@/shared/ui/TextInput'
import type { ParticipantRegistrationGateway } from '../services/ParticipantRegistrationService'
import { validateRequestedCompanyName } from '../services/membershipValidation'
import type { CompanyRequest } from '../types/membership'

type LoadState =
  | { status: 'LOADING' }
  | { status: 'ERROR' }
  | { status: 'READY'; companies: Company[]; pendingRequest: CompanyRequest | null }

type BusyAction = 'JOIN' | 'SUBMIT_REQUEST' | 'WITHDRAW' | null

interface CompanySelectionEntryStateProps {
  editionId: string
  userId: string
  registrationService: ParticipantRegistrationGateway
  onMembershipRefresh: () => Promise<boolean>
}

function actionMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : 'Registration could not be completed right now. No registration change was made.'
}

export function CompanySelectionEntryState({
  editionId,
  userId,
  registrationService,
  onMembershipRefresh,
}: CompanySelectionEntryStateProps) {
  const notify = useToast()
  const [loadState, setLoadState] = useState<LoadState>({ status: 'LOADING' })
  const [reloadVersion, setReloadVersion] = useState(0)
  const [search, setSearch] = useState('')
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null)
  const [showOtherCompany, setShowOtherCompany] = useState(false)
  const [requestedName, setRequestedName] = useState('')
  const [requestNameError, setRequestNameError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busyAction, setBusyAction] = useState<BusyAction>(null)
  const [confirmWithdrawal, setConfirmWithdrawal] = useState(false)
  const scopeRef = useRef(`${editionId}:${userId}`)
  scopeRef.current = `${editionId}:${userId}`

  useEffect(() => {
    let active = true
    setLoadState({ status: 'LOADING' })
    setActionError(null)
    setSelectedCompanyId(null)
    setShowOtherCompany(false)
    setRequestedName('')
    setConfirmWithdrawal(false)
    void registrationService.getPendingCompanyRequest(editionId, userId)
      .then(async (pendingRequest) => {
        if (!active) return
        if (pendingRequest) {
          setLoadState({ status: 'READY', companies: [], pendingRequest })
          return
        }
        const companies = await registrationService.listActiveCompanies()
        if (active) setLoadState({ status: 'READY', companies, pendingRequest: null })
      })
      .catch(() => {
        if (active) setLoadState({ status: 'ERROR' })
      })
    return () => { active = false }
  }, [editionId, registrationService, reloadVersion, userId])

  const filteredCompanies = useMemo(() => {
    if (loadState.status !== 'READY') return []
    const normalizedSearch = search.trim().toLocaleLowerCase()
    if (!normalizedSearch) return loadState.companies
    return loadState.companies.filter((company) => (
      company.name.toLocaleLowerCase().includes(normalizedSearch)
      || company.shortName?.toLocaleLowerCase().includes(normalizedSearch)
    ))
  }, [loadState, search])

  const selectedCompany = loadState.status === 'READY'
    ? loadState.companies.find((company) => company.id === selectedCompanyId) ?? null
    : null

  async function reconcileAfterFailure(scope: string, error: unknown) {
    const [pendingResult, membershipResult] = await Promise.allSettled([
      registrationService.getPendingCompanyRequest(editionId, userId),
      onMembershipRefresh(),
    ])
    if (scope !== scopeRef.current) return
    if (pendingResult.status === 'fulfilled') {
      setLoadState((current) => current.status === 'READY'
        ? { ...current, pendingRequest: pendingResult.value }
        : current)
    }
    if (membershipResult.status !== 'fulfilled' || !membershipResult.value) {
      setActionError(actionMessage(error))
    }
  }

  async function handleJoin() {
    if (!selectedCompany || busyAction) return
    const scope = scopeRef.current
    setBusyAction('JOIN')
    setActionError(null)
    try {
      await registrationService.joinEdition(editionId, userId, selectedCompany.id)
      if (scope !== scopeRef.current) return
      notify('success', 'Edition registration completed.')
      await onMembershipRefresh()
    } catch (error) {
      if (scope === scopeRef.current) await reconcileAfterFailure(scope, error)
    } finally {
      if (scope === scopeRef.current) setBusyAction(null)
    }
  }

  async function handleCompanyRequest(event: FormEvent) {
    event.preventDefault()
    if (busyAction) return
    const validationError = validateRequestedCompanyName(requestedName)
    setRequestNameError(validationError)
    if (validationError) return
    const scope = scopeRef.current
    setBusyAction('SUBMIT_REQUEST')
    setActionError(null)
    try {
      await registrationService.submitCompanyRequest(editionId, requestedName)
      if (scope !== scopeRef.current) return
      const pendingRequest = await registrationService.getPendingCompanyRequest(editionId, userId)
      if (scope !== scopeRef.current) return
      if (!pendingRequest) {
        await onMembershipRefresh()
        if (scope === scopeRef.current) {
          setActionError('The request state changed while this page was open. Refresh to see the latest registration state.')
        }
        return
      }
      if (loadState.status === 'READY') setLoadState({ ...loadState, pendingRequest })
      setRequestedName('')
      setShowOtherCompany(false)
      notify('success', 'Company request submitted.')
    } catch (error) {
      if (scope === scopeRef.current) await reconcileAfterFailure(scope, error)
    } finally {
      if (scope === scopeRef.current) setBusyAction(null)
    }
  }

  async function handleWithdrawal(request: CompanyRequest) {
    if (busyAction) return
    const scope = scopeRef.current
    setBusyAction('WITHDRAW')
    setActionError(null)
    try {
      await registrationService.withdrawCompanyRequest(editionId, request.id)
      if (scope !== scopeRef.current) return
      notify('success', 'Company request withdrawn.')
      const pendingRequest = await registrationService.getPendingCompanyRequest(editionId, userId)
      if (scope !== scopeRef.current) return
      setConfirmWithdrawal(false)
      if (!pendingRequest) {
        setReloadVersion((value) => value + 1)
        return
      }
      if (loadState.status === 'READY') setLoadState({ ...loadState, pendingRequest })
    } catch (error) {
      if (scope === scopeRef.current) await reconcileAfterFailure(scope, error)
    } finally {
      if (scope === scopeRef.current) setBusyAction(null)
    }
  }

  if (loadState.status === 'LOADING') {
    return <Panel className="flex min-h-64 items-center justify-center p-8"><LoadingIndicator label="Loading available companies" /></Panel>
  }

  if (loadState.status === 'ERROR') {
    return (
      <Panel className="p-4 sm:p-8">
        <Alert tone="error">Company options could not be loaded. No registration action was taken.</Alert>
        <Button className="mt-5" variant="secondary" onClick={() => setReloadVersion((value) => value + 1)}>Try again</Button>
      </Panel>
    )
  }

  if (loadState.pendingRequest) {
    const request = loadState.pendingRequest
    return (
      <Panel className="relative overflow-hidden p-4 sm:p-8">
        <div aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5 bg-festival-cyan" />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Company review</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-text-primary">Your company request is pending</h2>
          </div>
          <StatusBadge tone="info">Pending approval</StatusBadge>
        </div>
        <p className="mt-4 max-w-2xl text-sm leading-6 text-text-secondary">An administrator must resolve this request before an edition membership or Tarang ID can be issued.</p>
        <dl className="mt-6 border-y border-border py-5">
          <dt className="text-xs font-semibold uppercase tracking-wide text-text-secondary">Requested company</dt>
          <dd className="mt-1 text-lg font-bold text-text-primary">{request.requestedName}</dd>
        </dl>
        {actionError && <ToastFeedback tone="error" message={actionError} />}
        {!confirmWithdrawal ? (
          <Button className="mt-6" variant="secondary" onClick={() => setConfirmWithdrawal(true)}>Withdraw request</Button>
        ) : (
          <div className="mt-6 rounded-2xl border border-error/20 bg-error/5 p-4">
            <p className="font-semibold text-text-primary">Withdraw this pending request?</p>
            <p className="mt-1 text-sm leading-6 text-text-secondary">The request remains in history as withdrawn. You can submit another request afterwards.</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Button variant="danger" isLoading={busyAction === 'WITHDRAW'} loadingLabel="Withdrawing" onClick={() => void handleWithdrawal(request)}>Confirm withdrawal</Button>
              <Button variant="ghost" disabled={busyAction !== null} onClick={() => setConfirmWithdrawal(false)}>Keep request</Button>
            </div>
          </div>
        )}
      </Panel>
    )
  }

  return (
    <Panel className="relative overflow-hidden p-4 sm:p-8">
      <div aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5 bg-accent" />
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-action">Company selection</p>
      <h2 className="mt-3 text-3xl font-bold tracking-tight text-text-primary">Choose your company</h2>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-text-secondary">Your company will be recorded for this edition. It cannot be changed by participants after membership is created.</p>
      {actionError && <ToastFeedback tone="error" message={actionError} />}

      {!showOtherCompany ? (
        <div className="mt-7">
          <FormField htmlFor="company-search" label="Search Company Master" hint="Only active companies are available for participant registration.">
            <TextInput id="company-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by company name" autoComplete="off" />
          </FormField>
          <fieldset className="mt-5">
            <legend className="sr-only">Available companies</legend>
            {filteredCompanies.length > 0 ? (
              <div className="max-h-80 space-y-2 overflow-y-auto pr-1" role="radiogroup" aria-label="Available companies">
                {filteredCompanies.map((company) => (
                  <label key={company.id} className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 transition-colors ${selectedCompanyId === company.id ? 'border-primary bg-primary/7' : 'border-border bg-surface hover:border-primary/40'}`}>
                    <input type="radio" name="selected-company" value={company.id} checked={selectedCompanyId === company.id} onChange={() => setSelectedCompanyId(company.id)} className="h-5 w-5 accent-primary" />
                    <span className="min-w-0"><span className="block font-semibold text-text-primary">{company.name}</span>{company.shortName && <span className="block text-xs text-text-secondary">{company.shortName}</span>}</span>
                  </label>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-border bg-background p-5 text-sm text-text-secondary">No active company matches this search.</div>
            )}
          </fieldset>

          {selectedCompany && (
            <div className="mt-6 rounded-2xl border border-primary/20 bg-primary/5 p-5">
              <p className="text-xs font-bold uppercase tracking-wide text-primary">Confirm company</p>
              <p className="mt-2 text-lg font-bold text-text-primary">{selectedCompany.name}</p>
              <p className="mt-2 text-sm leading-6 text-text-secondary">Joining creates your edition membership and requests a server-issued Tarang ID. This company cannot be changed by you afterwards.</p>
              <Button className="mt-4 w-full sm:w-auto" isLoading={busyAction === 'JOIN'} loadingLabel="Joining edition" disabled={busyAction !== null} onClick={() => void handleJoin()}>Join this edition</Button>
            </div>
          )}

          <div className="mt-7 border-t border-border pt-6">
            <p className="font-semibold text-text-primary">Company not listed?</p>
            <p className="mt-1 text-sm leading-6 text-text-secondary">Submit the company name for admin review. No membership or Tarang ID is created while the request is pending.</p>
            <Button className="mt-4 w-full sm:w-auto" variant="secondary" disabled={busyAction !== null} onClick={() => { setShowOtherCompany(true); setSelectedCompanyId(null) }}>Request another company</Button>
          </div>
        </div>
      ) : (
        <form className="mt-7 max-w-2xl" onSubmit={(event) => void handleCompanyRequest(event)} noValidate>
          <FormField htmlFor="requested-company-name" label="Company name" error={requestNameError} hint="Use the official company name. The server checks active Company Master records before accepting a request.">
            <TextInput id="requested-company-name" value={requestedName} onChange={(event) => { setRequestedName(event.target.value); setRequestNameError(null) }} hasError={Boolean(requestNameError)} aria-describedby={requestNameError ? 'requested-company-name-error' : 'requested-company-name-hint'} maxLength={120} autoComplete="organization" />
          </FormField>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Button className="w-full sm:w-auto" type="submit" isLoading={busyAction === 'SUBMIT_REQUEST'} loadingLabel="Submitting request" disabled={busyAction !== null}>Submit for review</Button>
            <Button className="w-full sm:w-auto" type="button" variant="ghost" disabled={busyAction !== null} onClick={() => { setShowOtherCompany(false); setRequestNameError(null) }}>Back to companies</Button>
          </div>
        </form>
      )}
    </Panel>
  )
}
