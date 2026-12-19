import { ToastFeedback } from '@/shared/ui/ToastFeedback'
import { useState } from 'react'
import { Panel } from '@/shared/ui/Panel'
import { Button } from '@/shared/ui/Button'
import { setParticipantEligibility, type ParticipantCategory } from '../services/participantEligibilityService'

export function ParticipantEligibilityAdmin({ editionId }: { editionId: string }) {
  const [userId, setUserId] = useState('')
  const [category, setCategory] = useState<ParticipantCategory>('UNSPECIFIED')
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
  async function save() {
    if (!confirmed || busy || !userId.trim()) return
    setBusy(true); setMessage('')
    try {
      await setParticipantEligibility(editionId, userId.trim(), category)
      setFailed(false); setMessage('Eligibility record saved.'); setConfirmed(false); setUserId('')
    } catch { setFailed(true); setMessage('Unable to save eligibility. Check the UID, edition lifecycle and admin access.') }
    finally { setBusy(false) }
  }
  return <Panel className="space-y-3 p-5">
    <h2 className="font-bold">Participant competition eligibility</h2>
    <p className="text-sm text-text-secondary">Record an organizer-confirmed competition category only after the participant has agreed to provide it. This is private and applies only to this edition. Do not infer category from a name or appearance.</p>
    <label className="block text-sm">Firebase user UID<input className="mt-1 block w-full rounded-xl border border-border bg-surface p-3" value={userId} disabled={busy} onChange={(e) => { setUserId(e.target.value); setConfirmed(false) }} /></label>
    <label className="block text-sm">Competition category<select className="mt-1 block w-full rounded-xl border border-border bg-surface p-3" value={category} disabled={busy} onChange={(e) => { setCategory(e.target.value as ParticipantCategory); setConfirmed(false) }}><option value="UNSPECIFIED">Unspecified / withdraw classification</option><option value="MEN">Men</option><option value="WOMEN">Women</option></select></label>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={confirmed} disabled={busy} onChange={(e) => setConfirmed(e.target.checked)} />I confirm the participant's agreement and the correct UID and category.</label>
    <Button disabled={busy || !confirmed || !userId.trim()} onClick={() => void save()}>Save eligibility</Button>
    {message && <ToastFeedback tone={failed ? 'error' : 'success'} message={message} />}
  </Panel>
}
