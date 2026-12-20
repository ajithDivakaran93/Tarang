import { ToastFeedback } from '@/shared/ui/ToastFeedback'
import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Button } from '@/shared/ui/Button'
import { Alert } from '@/shared/ui/Alert'
import { Panel } from '@/shared/ui/Panel'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'
import { StatusBadge } from '@/shared/ui/StatusBadge'
import { companyPortalService } from '../services/companyPortalServiceInstance'
import type { CompanyAccountSummary } from '../types/companyPortal'

export function AdminCompanyAccountsPage() {
  const { editionId = '' } = useParams()
  return <CompanyAccountsWorkspace key={editionId} editionId={editionId} />
}

function CompanyAccountsWorkspace({ editionId }: { editionId: string }) {
  const [loading, setLoading] = useState(true)
  const [accounts, setAccounts] = useState<CompanyAccountSummary[]>([]); const [error, setError] = useState(''); const [busy, setBusy] = useState(''); const [actionMessage,setActionMessage]=useState<{tone:'success'|'error';text:string}|null>(null)
  const refresh = useCallback(async () => { setLoading(true); try { setAccounts(await companyPortalService.listAccountsForAdmin(editionId)); setError('') } catch { setError('Company Account requests could not be loaded.') } finally { setLoading(false) } }, [editionId])
  useEffect(() => { void refresh() }, [refresh])
  async function decide(companyId: string, decision: 'APPROVE' | 'REJECT' | 'REVOKE') { if (busy) return; setBusy(companyId); setActionMessage(null); try { await companyPortalService.reviewAccount(editionId, companyId, decision); setActionMessage({tone:'success',text:'Company Account updated.'}); await refresh() } catch { setActionMessage({tone:'error',text:'The request changed or could not be reviewed.'}) } finally { setBusy('') } }
  return <div className="space-y-6"><header><p className="text-xs font-bold uppercase tracking-[0.2em] text-action">Admin verification</p><h1 className="mt-2 text-3xl font-bold text-primary">Company Accounts</h1><p className="mt-2 text-text-secondary">Approval creates an explicit edition/company role assignment. It never changes the user's global profile.</p></header>{error && <Alert tone="error">{error}</Alert>}{actionMessage && <ToastFeedback tone={actionMessage.tone} message={actionMessage.text} />}<div className="space-y-4">{loading ? <LoadingIndicator label="Loading company accounts" /> : error ? <Button variant="secondary" onClick={() => void refresh()}>Retry</Button> : accounts.length === 0 ? <Panel className="p-8 text-center">No Company Account requests.</Panel> : accounts.map((account) => <Panel key={account.companyId} className="flex flex-col items-start justify-between gap-4 p-4 sm:flex-row sm:items-center sm:p-5"><div><h2 className="text-lg font-bold text-primary">{account.companyName}</h2><p className="mt-1 text-sm text-text-secondary">Requester: {account.requestedByUid}</p></div><div className="flex w-full flex-wrap items-center gap-2 sm:w-auto"><StatusBadge>{account.status}</StatusBadge>{account.status === 'PENDING' && <><Button disabled={Boolean(busy)} isLoading={busy === account.companyId} onClick={() => void decide(account.companyId, 'APPROVE')}>Approve</Button><Button variant="danger" disabled={Boolean(busy)} onClick={() => void decide(account.companyId, 'REJECT')}>Reject</Button></>}{account.status === 'APPROVED' && <Button variant="danger" disabled={Boolean(busy)} onClick={() => void decide(account.companyId, 'REVOKE')}>Revoke</Button>}</div></Panel>)}</div></div>
}
