import { ToastFeedback } from '@/shared/ui/ToastFeedback'
import { useState } from 'react'
import { httpsCallable } from 'firebase/functions'
import { functions } from '@/lib/firebase/client'
import { Button } from '@/shared/ui/Button'

export function TestEditionAccessPanel({ editionId }: { editionId: string }) {
  const [uid, setUid] = useState('')
  const [mobileMode, setMobileMode] = useState(true)
  const [confirm, setConfirm] = useState<boolean | null>(null)
  const target = uid.trim()
  const mobile = /^\d{10}$/.test(target) ? '+91' + target : target
  const valid = mobileMode ? /^\+[1-9]\d{7,14}$/.test(mobile) : Boolean(target)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
  async function change(active: boolean) {
    if (!valid || busy) return
    setBusy(true); setMessage('')
    try {
      await httpsCallable(functions, 'manageTestEditionAccess')({ editionId, ...(mobileMode ? { mobile } : { uid: target }), active })
      setFailed(false); setMessage(active ? 'Tester access granted.' : 'Tester access revoked.')
    } catch { setFailed(true); setMessage('Unable to change tester access. Check the account identifier and verification status.') }
    finally { setBusy(false); setConfirm(null) }
  }
  return <div className="space-y-3 pb-3">
        <p className="text-sm text-text-secondary">Only verified accounts can receive access. Test editions remain private.</p>
    <label className="block text-sm font-semibold">{mobileMode ? 'Tester mobile number' : 'Tester Firebase UID'}<input type={mobileMode ? 'tel' : 'text'} placeholder={mobileMode ? '+91 or 10-digit mobile' : undefined} className="mt-1 block min-h-11 w-full rounded-lg border border-border bg-surface px-3" value={uid} disabled={busy} onChange={(event) => { setUid(event.target.value); setConfirm(null) }} /></label><button type="button" className="min-h-11 text-sm font-semibold text-primary" disabled={busy} onClick={() => { setMobileMode(value => !value); setUid(''); setConfirm(null) }}>{mobileMode ? 'Use Firebase UID instead' : 'Use mobile number instead'}</button>
    <div className="flex flex-wrap gap-2"><Button disabled={busy || !valid} onClick={() => setConfirm(true)}>Grant access</Button><Button variant="secondary" disabled={busy || !valid} onClick={() => setConfirm(false)}>Revoke access</Button></div>
    {confirm !== null && <div className="rounded-lg border border-border p-3"><p className="text-sm">{confirm ? 'Grant' : 'Revoke'} access for {mobileMode ? mobile : target}?</p><div className="mt-2 flex flex-wrap gap-2"><Button isLoading={busy} onClick={() => void change(confirm)}>Confirm</Button><Button variant="ghost" disabled={busy} onClick={() => setConfirm(null)}>Cancel</Button></div></div>}{message && <ToastFeedback tone={failed ? 'error' : 'success'} message={message} />}
    <div className="flex flex-wrap gap-2"><Button variant="secondary" onClick={() => { void Promise.resolve().then(() => navigator.clipboard.writeText(`${window.location.origin}/editions/${editionId}`)).then(() => {setFailed(false);setMessage('Tester link copied.')}).catch(() => {setFailed(true);setMessage('Unable to copy. Open the tester link instead.')}) }}>Copy tester link</Button><a className="inline-flex min-h-11 items-center text-sm font-semibold text-primary" href={`/editions/${editionId}`}>Open tester link</a></div>
  </div>
}
