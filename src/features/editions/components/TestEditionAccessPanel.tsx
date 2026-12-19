import { ToastFeedback } from '@/shared/ui/ToastFeedback'
import { useState } from 'react'
import { httpsCallable } from 'firebase/functions'
import { functions } from '@/lib/firebase/client'
import { Button } from '@/shared/ui/Button'
import { Panel } from '@/shared/ui/Panel'

export function TestEditionAccessPanel({ editionId }: { editionId: string }) {
  const [uid, setUid] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
  async function change(active: boolean) {
    if (!uid.trim() || busy) return
    setBusy(true); setMessage('')
    try {
      await httpsCallable(functions, 'manageTestEditionAccess')({ editionId, uid: uid.trim(), active })
      setFailed(false); setMessage(active ? 'Tester access granted.' : 'Tester access revoked.')
    } catch { setFailed(true); setMessage('Unable to change tester access. Check the Firebase UID and account status.') }
    finally { setBusy(false) }
  }
  return <Panel className="space-y-3 p-5">
    <h2 className="font-bold">Authorized testers</h2>
    <p className="text-sm text-text-secondary">Grant access using the Firebase UID of an existing verified user. Test editions never appear in public discovery.</p>
    <label className="block text-sm">Tester Firebase UID<input className="mt-1 block w-full rounded-xl border border-border bg-surface p-3" value={uid} disabled={busy} onChange={(event) => setUid(event.target.value)} /></label>
    <div className="flex flex-wrap gap-2"><Button disabled={busy || !uid.trim()} onClick={() => void change(true)}>Grant access</Button><Button variant="secondary" disabled={busy || !uid.trim()} onClick={() => void change(false)}>Revoke access</Button></div>
    {message && <ToastFeedback tone={failed ? 'error' : 'success'} message={message} />}
    <p className="text-sm">Share this link only with authorized testers after they sign in: <a className="break-all underline" href={`/editions/${editionId}`}>{`${window.location.origin}/editions/${editionId}`}</a></p>
  </Panel>
}
