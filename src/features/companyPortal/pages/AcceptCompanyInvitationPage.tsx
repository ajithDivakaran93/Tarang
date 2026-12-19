import { useToast } from '@/shared/ui/toastContext'
import { ToastFeedback } from '@/shared/ui/ToastFeedback'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Button } from '@/shared/ui/Button'
import { Alert } from '@/shared/ui/Alert'
import { Panel } from '@/shared/ui/Panel'
import { companyPortalService } from '../services/companyPortalServiceInstance'

export function AcceptCompanyInvitationPage() {
  const notify = useToast()
  const { token = '' } = useParams(); const [state, setState] = useState<'READY' | 'BUSY' | 'DONE'>('READY'); const [error, setError] = useState('')
  async function accept() { setState('BUSY'); setError(''); try { await companyPortalService.acceptInvitation(token); setState('DONE'); notify('success', 'Company invitation accepted.') } catch { setError('This invitation is invalid, expired, revoked, already used by another account, or does not match your edition company.'); setState('READY') } }
  return <Panel className="mx-auto max-w-2xl p-7 sm:p-9"><p className="text-xs font-bold uppercase tracking-[0.2em] text-action">Private company invitation</p><h1 className="mt-2 text-3xl font-bold text-primary">Confirm with your participant account</h1><p className="mt-3 text-text-secondary">The link is single-use and is not authority by itself. Tarang verifies your signed-in identity, active profile and matching edition membership.</p>{state === 'DONE' ? <div className="mt-6"><Alert tone="info">Associate invitations still require HR verification before bulk-registration use.</Alert><Link className="mt-5 inline-flex min-h-11 items-center font-bold text-primary" to="/company">Open Company Portal →</Link></div> : <><Button className="mt-6" isLoading={state === 'BUSY'} onClick={() => void accept()}>Accept secure invitation</Button>{error && <ToastFeedback tone="error" message={error} />}</>}</Panel>
}
