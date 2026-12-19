import { useToast } from '@/shared/ui/toastContext'
import { ToastFeedback } from '@/shared/ui/ToastFeedback'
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
import { prepareParticipantCheckout, type ParticipantCheckoutQuote } from '@/features/payments/services/participantCheckoutService'
import type { EventRegistration } from '../types/eventRegistration'

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })

export function RegistrationCartPage() {
  const notify = useToast()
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
  const [actionError, setActionError] = useState('')
  const [revision, setRevision] = useState(0)
  const [now, setNow] = useState(() => new Date())
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [quote, setQuote] = useState<ParticipantCheckoutQuote | null>(null)
  const [checkoutError, setCheckoutError] = useState('')
  useEffect(() => {
    let active = true
    void eventRegistrationService.listMine(editionId).then((entries) => {
      if (active) { setItems(entries); setNow(new Date()) }
    }).catch(() => { if (active) setError('Unable to load your registration summary.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [editionId, revision])
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  const cart = buildRegistrationCart(items, editionId, uid, now)
  const activeQuote = quote && Date.parse(quote.expiresAt) > now.getTime() && quote.items.length === cart.entries.length && quote.items.every((item) => cart.entries.some((entry) => entry.id === item.registrationId && entry.amountPaise === item.amountPaise)) ? quote : null
  function refresh() { setQuote(null); setCheckoutError(''); setLoading(true); setError(''); setConfirm(''); setRevision((value) => value + 1) }
  async function reviewCheckout() {
    if (busy || !cart.entries.length || cart.entries.length > 50) return
    setBusy(true); setQuote(null); setCheckoutError('')
    try { setQuote(await prepareParticipantCheckout(editionId, cart.entries.map((entry) => entry.id))); notify('success', 'Registration fees verified.') }
    catch { setCheckoutError('Registration fees could not be verified. Refresh and try again.') }
    finally { setBusy(false) }
  }
  async function remove(id: string) {
    if (busy || !cart.entries.some((entry) => entry.id === id && entry.initiatorUserId === uid)) return
    setBusy(true); setActionError(''); setQuote(null); setCheckoutError('')
    try { const result = await eventRegistrationService.cancel(editionId, id); setItems((old) => old.map((entry) => entry.id === id ? result : entry)); notify('success', 'Registration withdrawn.'); refresh() }
    catch (cause) { setActionError(eventRegistrationErrorMessage(cause)) }
    finally { setBusy(false); setConfirm('') }
  }
  return <div className="space-y-6">
    <header><nav className="flex flex-wrap gap-4" aria-label="Edition navigation"><Link to={'/editions/' + editionId + '/events'} className="inline-flex min-h-11 items-center font-semibold text-primary">← Explore events</Link><Link to={'/participant/editions/' + editionId + '/events'} className="inline-flex min-h-11 items-center font-semibold text-primary">My Registrations</Link></nav><h1 className="mt-3 text-3xl font-bold text-primary">Registration Summary</h1><p className="mt-2 text-text-secondary">Review your submitted registrations and complete the combined registration fee when payment becomes available. Group entries appear here after all members accept. Company-paid entries are handled by your company.</p></header>
    {error && <Alert tone="error">{error}</Alert>}{actionError && <ToastFeedback tone="error" message={actionError} />}
    <Button variant="secondary" disabled={loading || busy} onClick={refresh}>Refresh registrations</Button>
    {loading ? <LoadingIndicator label="Loading registrations" /> : !error && <>
      {cart.entries.length === 0 ? <Panel className="p-6">No registrations awaiting payment. <Link className="font-bold text-primary underline" to={'/editions/' + editionId + '/events'}>Explore events</Link>.</Panel> : cart.entries.map((entry) => <Panel key={entry.id} className="space-y-3 p-5">
        <div className="flex flex-wrap justify-between gap-3"><Link className="font-bold text-primary" to={'/participant/editions/' + editionId + '/registrations/' + entry.id}>{entry.eventNameSnapshot}</Link><span className="font-semibold">{currency.format(entry.amountPaise / 100)}</span></div>
        <p className="text-sm text-text-secondary">{entry.type} · Payment due {entry.expiresAt?.toLocaleString('en-IN')}</p>
        {entry.initiatorUserId === uid && (confirm === entry.id ? <div className="flex flex-wrap gap-2"><span>Withdraw this pending registration?</span><Button variant="danger" disabled={busy} isLoading={busy} onClick={() => void remove(entry.id)}>Confirm Withdrawal</Button><Button variant="ghost" disabled={busy} onClick={() => setConfirm('')}>Keep Registration</Button></div> : <Button variant="secondary" disabled={busy || Boolean(confirm)} onClick={() => setConfirm(entry.id)}>Withdraw Registration</Button>)}
      </Panel>)}
      <Panel className="space-y-3 p-5"><div className="flex justify-between font-bold"><span>Total Registration Fee</span><span>{currency.format(cart.totalAmountPaise / 100)}</span></div><Alert tone="info">Online payment is not available yet. New paid registrations are held for 48 hours; check each payment deadline.</Alert>{checkoutError && <ToastFeedback tone="error" message={checkoutError} />}{cart.entries.length > 50 && <Alert tone="info">Checkout supports at most 50 entries at a time.</Alert>}<Button disabled={busy || Boolean(confirm) || !cart.entries.length || cart.entries.length > 50} onClick={() => void reviewCheckout()}>Review Registration Fees</Button>{activeQuote && <div className="space-y-2 border-t border-border pt-3"><p className="font-semibold">Server-verified total: {currency.format(activeQuote.amountPaise / 100)}</p><p className="text-sm text-text-secondary">Valid until {new Date(activeQuote.expiresAt).toLocaleString('en-IN')}. No payment order created.</p></div>}<Button variant="secondary" disabled>Complete Payment</Button></Panel>
      <Link className="font-semibold text-primary" to={'/editions/' + editionId + '/events'}>Explore events →</Link>
    </>}
  </div>
}
