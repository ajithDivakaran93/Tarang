import { ToastFeedback } from '@/shared/ui/ToastFeedback'
import { useState } from 'react'
import { Button } from '@/shared/ui/Button'
import { Panel } from '@/shared/ui/Panel'
import { grantModelConsent } from '../services/modelConsentService'
export function ModelConsentPanel({ editionId, eventId }: { editionId: string; eventId: string }) {
  const [id, setId] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
  async function submit(decision: 'GRANT' | 'REVOKE') {
    if (!id.trim() || !confirmed || busy) return
    setBusy(true); setMessage('')
    try {
      await grantModelConsent(editionId, eventId, id.trim(), decision)
      setFailed(false); setConfirmed(false); setMessage(decision === 'GRANT' ? 'Model consent recorded. The competitor may now register.' : 'Consent revoked for future registrations. Contact the organizer about existing entries.')
    } catch { setFailed(true); setMessage('Unable to process consent. Verify the competitor Tarang ID, company and registration status.') }
    finally { setBusy(false) }
  }
  return <Panel className="space-y-4 p-5">
    <h2 className="font-bold">Participate as a supporting model</h2>
    <p className="text-sm text-text-secondary">Sign in as the model, enter the competing artist's Tarang ID and give consent before the artist or HR registers. Models are not competing participants. This initial workflow requires both people to belong to the same edition company.</p>
    <label className="block text-sm">Competitor Tarang ID<input className="mt-1 block w-full rounded-xl border border-border bg-surface p-3" disabled={busy} value={id} onChange={(e) => { setId(e.target.value); setConfirmed(false) }} /></label>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={confirmed} disabled={busy} onChange={(e) => setConfirmed(e.target.checked)} />I confirm my decision for this competitor and event.</label>
    <div className="flex flex-wrap gap-2"><Button disabled={busy || !confirmed || !id.trim()} onClick={() => void submit('GRANT')}>Give model consent</Button><Button variant="secondary" disabled={busy || !confirmed || !id.trim()} onClick={() => void submit('REVOKE')}>Revoke consent</Button></div>
    {message && <ToastFeedback tone={failed ? 'error' : 'success'} message={message} />}
  </Panel>
}
