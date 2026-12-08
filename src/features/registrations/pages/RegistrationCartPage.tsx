import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { Panel } from '@/shared/ui/Panel'
import { LoadingIndicator } from '@/shared/ui/LoadingIndicator'
import { buildRegistrationCart } from '../services/registrationCart'
import { eventRegistrationService } from '../services/eventRegistrationServiceInstance'
import { eventRegistrationErrorMessage } from '../services/EventRegistrationService'
import type { EventRegistration } from '../types/eventRegistration'

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })

export function RegistrationCartPage() {
  const { editionId = '' } = useParams()
  const { session } = useAuth()
  if (session.status !== 'AUTHENTICATED') return null
  const uid = session.firebaseUser.uid
  return <CartWorkspace key={editionId + ':' + uid} editionId={editionId} uid={uid} />
}

function CartWorkspace({ editionId, uid }: { editionId: string; uid: string }) {
  const [items, setItems] = useState<EventRegistration[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [now, setNow] = useState(() => new Date())
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let active = true
    void eventRegistrationService.listMine(editionId).then((entries) => {
      if (active) { setItems(entries); setNow(new Date()) }
    }).catch(() => { if (active) setError('Unable to load your cart.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [editionId, revision])
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  const cart = buildRegistrationCart(items, editionId, uid, now)
  function refresh() { setLoading(true); setError(''); setConfirm(''); setRevision((value) => value + 1) }
  async function remove(id: string) {
    if (busy || !cart.entries.some((entry) => entry.id === id && entry.initiatorUserId === uid)) return
    setBusy(true); setError('')
    try { const result = await eventRegistrationService.cancel(editionId, id); setItems((old) => old.map((entry) => entry.id === id ? result : entry)); refresh() }
    catch (cause) { setError(eventRegistrationErrorMessage(cause)) }
    finally { setBusy(false); setConfirm('') }
  }
  return <div className="space-y-6">
    <header><Link to={'/participant/editions/' + editionId + '/events'} className="font-semibold text-primary">← My events</Link><h1 className="mt-3 text-3xl font-bold text-primary">Registration cart</h1><p className="mt-2 text-text-secondary">Review your active personal payment reservations. Company-paid entries and entries awaiting consent are not included.</p></header>
    {error && <Alert tone="error">{error}</Alert>}
    <Button variant="secondary" disabled={loading || busy} onClick={refresh}>Refresh cart</Button>
    {loading ? <LoadingIndicator label="Loading cart" /> : !error && <>
      {cart.entries.length === 0 ? <Panel className="p-6">No active payable registrations.</Panel> : cart.entries.map((entry) => <Panel key={entry.id} className="space-y-3 p-5">
        <div className="flex flex-wrap justify-between gap-3"><Link className="font-bold text-primary" to={'/participant/editions/' + editionId + '/registrations/' + entry.id}>{entry.eventNameSnapshot}</Link><span className="font-semibold">{currency.format(entry.amountPaise / 100)}</span></div>
        <p className="text-sm text-text-secondary">{entry.type} · Reservation expires {entry.expiresAt?.toLocaleString('en-IN')}</p>
        {entry.initiatorUserId === uid && (confirm === entry.id ? <div className="flex flex-wrap gap-2"><span>Cancel this pending registration?</span><Button variant="danger" isLoading={busy} onClick={() => void remove(entry.id)}>Confirm removal</Button><Button variant="ghost" disabled={busy} onClick={() => setConfirm('')}>Keep entry</Button></div> : <Button variant="secondary" disabled={busy || Boolean(confirm)} onClick={() => setConfirm(entry.id)}>Remove from cart</Button>)}
      </Panel>)}
      <Panel className="space-y-3 p-5"><div className="flex justify-between font-bold"><span>Total payable</span><span>{currency.format(cart.totalAmountPaise / 100)}</span></div><Alert tone="info">Online checkout is not active yet. This total is a preview of server-recorded fees; no payment has been collected.</Alert><Button disabled>Proceed to payment</Button></Panel>
      <Link className="font-semibold text-primary" to={'/editions/' + editionId + '/events'}>Explore events →</Link>
    </>}
  </div>
}
