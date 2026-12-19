import { ToastFeedback } from '@/shared/ui/ToastFeedback'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { companyService } from '@/features/company/services/companyServiceInstance'
import type { Company } from '@/features/company/types/company'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { Panel } from '@/shared/ui/Panel'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'
import { AdminCompanyRequestRepository, type AdminCompanyRequestDecision } from '../repositories/FirestoreParticipantRegistrationRepository'
import type { CompanyRequest } from '../types/membership'

const repository = new AdminCompanyRequestRepository()

export function AdminCompanyRequestsPage() {
  const { editionId = '' } = useParams()
  return <CompanyRequestWorkspace key={editionId} editionId={editionId} />
}

function CompanyRequestWorkspace({ editionId }: { editionId: string }) {
  const [requests, setRequests] = useState<CompanyRequest[]>([])
  const [companies, setCompanies] = useState<Company[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const [revision, setRevision] = useState(0)
  const [confirmation, setConfirmation] = useState<{ request: CompanyRequest; decision: AdminCompanyRequestDecision } | null>(null)

  useEffect(() => {
    let active = true
    void Promise.all([repository.listPending(editionId), companyService.list()])
      .then(([items, directory]) => {
        if (!active) return
        setRequests(items)
        setCompanies(directory.filter((company) => company.status === 'ACTIVE'))
      })
      .catch(() => { if (active) setError('Unable to load company requests. Please retry.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [editionId, revision])

  function refresh() {
    setError('')
    setLoading(true)
    setRevision((value) => value + 1)
  }

  async function resolve() {
    if (!confirmation || busy) return
    setBusy(true)
    setError('')
    setNotice(''); setActionError('')
    try {
      await repository.resolve(editionId, confirmation.request.id, confirmation.decision)
      setNotice('Company request resolved successfully.')
      setConfirmation(null)
      refresh()
    } catch {
      setConfirmation(null)
      setActionError('Unable to resolve the request. Refresh and verify the current request and Company Master before retrying.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <Link to={'/admin/editions/' + editionId} className="text-sm font-semibold text-primary">← Edition settings</Link>
        <h1 className="mt-3 text-3xl font-bold text-text-primary">Participant company requests</h1>
        <p className="mt-2 text-sm text-text-secondary">Map a request to an active company, approve a new canonical company, or reject the request. Approval creates the participant membership through the trusted backend.</p>
      </header>
      {error && <Alert tone="error">{error}</Alert>}{actionError && <ToastFeedback tone="error" message={actionError} />}
      {notice && <ToastFeedback tone="success" message={notice} />}
      <Button variant="secondary" disabled={loading || busy || Boolean(confirmation)} onClick={refresh}>Refresh requests</Button>
      {loading ? <LoadingIndicator label="Loading company requests" /> : !error && requests.length === 0 ? <Panel className="p-6">No pending company requests.</Panel> : null}
      {!loading && requests.map((request) => (
        <RequestCard key={request.id} request={request} companies={companies} disabled={busy || Boolean(confirmation) || Boolean(error)} onChoose={(decision) => setConfirmation({ request, decision })} />
      ))}
      {confirmation && <Panel className="space-y-4 p-5">
        <h2 className="font-bold text-text-primary">Confirm resolution: {confirmation.request.requestedName}</h2>
        <p className="text-sm text-text-secondary">{confirmation.decision.decision === 'APPROVE_EXISTING' ? 'Map to ' + companies.find((company) => company.id === (confirmation.decision as { companyId: string }).companyId)?.name : confirmation.decision.decision === 'APPROVE_NEW' ? 'Create a new Company Master record and approve membership.' : 'Reject this pending request.'}</p>
        <div className="flex flex-wrap gap-3">
          <Button isLoading={busy} onClick={() => void resolve()}>Confirm resolution</Button>
          <Button variant="ghost" disabled={busy} onClick={() => setConfirmation(null)}>Cancel</Button>
        </div>
      </Panel>}
    </div>
  )
}

function RequestCard({ request, companies, disabled, onChoose }: { request: CompanyRequest; companies: Company[]; disabled: boolean; onChoose(decision: AdminCompanyRequestDecision): void }) {
  const [companyId, setCompanyId] = useState('')
  const existingMatch = companies.some((company) => company.normalizedName === request.normalizedRequestedName)
  return <Panel className="space-y-4 p-5">
    <div>
      <h2 className="text-lg font-bold text-text-primary">{request.requestedName}</h2>
      <p className="text-sm text-text-secondary">Participant UID: {request.userId}</p>
      <p className="text-sm text-text-secondary">Requested: {request.createdAt.toLocaleString()}</p>
    </div>
    <label className="block text-sm font-semibold text-text-primary">
      Map to existing company
      <select className="mt-2 block min-h-11 w-full rounded-xl border border-border bg-surface p-2" value={companyId} disabled={disabled} onChange={(event) => setCompanyId(event.target.value)}>
        <option value="">Select active company</option>
        {companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}
      </select>
    </label>
    <div className="flex flex-wrap gap-2">
      <Button disabled={disabled || !companies.some((company) => company.id === companyId)} onClick={() => onChoose({ decision: 'APPROVE_EXISTING', companyId })}>Approve existing</Button>
      <Button variant="secondary" disabled={disabled || existingMatch} onClick={() => onChoose({ decision: 'APPROVE_NEW' })}>Approve as new company</Button>
      <Button variant="danger" disabled={disabled} onClick={() => onChoose({ decision: 'REJECT' })}>Reject</Button>
    </div>
    {existingMatch && <p className="text-sm text-text-secondary">An active company with this normalized name exists. Map the request instead of creating a duplicate.</p>}
  </Panel>
}
