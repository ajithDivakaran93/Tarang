import { WithdrawalDialog } from '../components/WithdrawalDialog'
import { formatRegistrationDeadline } from '../services/registrationDeadline'
import { ParticipantEditionNav } from '@/features/participant/components/ParticipantEditionNav'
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
import { eventRegistrationErrorMessage, type EventRegistrationService } from '../services/EventRegistrationService'
import { prepareParticipantCheckout, type ParticipantCheckoutQuote } from '@/features/payments/services/participantCheckoutService'
import type { EventRegistration } from '../types/eventRegistration'

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })

type FeeGateway = Pick<EventRegistrationService, 'listMine' | 'cancel'>

export function RegistrationCartPage({ gateway = eventRegistrationService }: { gateway?: FeeGateway } = {}) {
  const { editionId = '' } = useParams()
  const { session } = useAuth()
  if (session.status !== 'AUTHENTICATED') return null
  const uid = session.firebaseUser.uid
  return <CartWorkspace key={editionId + ':' + uid} editionId={editionId} uid={uid} gateway={gateway} />
}

function CartWorkspace({ editionId, uid, gateway }: { editionId: string; uid: string; gateway: FeeGateway }) {
  const notify = useToast()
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
    void gateway.listMine(editionId).then((entries) => {
      if (active) { setItems(entries); setNow(new Date()) }
    }).catch(() => { if (active) setError('Unable to load your registration fees.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [editionId, revision, gateway])
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  const cart = buildRegistrationCart(items, editionId, uid, now)
  const selectedEntry = cart.entries.find(entry => entry.id === confirm)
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
    try { const result = await gateway.cancel(editionId, id); setItems((old) => old.map((entry) => entry.id === id ? result : entry)); notify('success', 'Registration withdrawn.'); refresh() }
    catch (cause) { setActionError(eventRegistrationErrorMessage(cause)) }
    finally { setBusy(false); setConfirm('') }
  }
  return <div className="space-y-4 sm:space-y-6">
    <h1 className="text-2xl font-bold tracking-tight text-primary sm:text-3xl">Registration Fees</h1>
    <ParticipantEditionNav editionId={editionId} current="fees" feeCount={loading ? undefined : cart.entries.length}/>
    <p className="text-sm leading-6 text-text-secondary">Company-paid entries are handled by your company.</p>
    {error && <Alert tone="error">{error}</Alert>}{actionError && <ToastFeedback tone="error" message={actionError} />}
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold text-primary">Pending entries ({loading ? "…" : cart.entries.length})</h2><Button variant="secondary" disabled={loading || busy} onClick={refresh}>Refresh</Button></div>
    {loading ? <LoadingIndicator label="Loading registrations" /> : !error && <>
      <div className="mx-auto max-w-4xl space-y-3">
      {cart.entries.length === 0 ? <Panel className="p-5">No registrations awaiting payment. <Link className="font-bold text-primary underline" to={'/editions/' + editionId + '/events'}>Explore events</Link>.</Panel> : <ul aria-label="Itemized registration fees" className="divide-y divide-border rounded-xl border border-border bg-surface px-4 sm:px-6">
      {cart.entries.map(entry => <li key={entry.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 py-3">
        <Link className="min-w-0 break-words font-semibold leading-snug text-primary hover:underline" to={'/participant/editions/' + editionId + '/registrations/' + entry.id}>{entry.eventNameSnapshot}</Link>
        <span className="whitespace-nowrap text-right font-bold tabular-nums text-primary">{currency.format(entry.amountPaise / 100)}</span>
        <p className="col-span-2 text-xs leading-5 text-text-secondary">{entry.type === 'GROUP' ? 'Group' : 'Solo'} · Payment due {formatRegistrationDeadline(entry.expiresAt)}</p>
        {entry.initiatorUserId === uid && <button type="button" className="col-span-2 justify-self-start min-h-11 text-sm font-semibold text-text-secondary underline-offset-4 hover:underline" disabled={busy || Boolean(selectedEntry)} aria-label={"Withdraw " + entry.eventNameSnapshot} onClick={() => setConfirm(entry.id)}>Withdraw</button>}
      </li>)}
      </ul>}
      {selectedEntry && <WithdrawalDialog eventName={selectedEntry.eventNameSnapshot} busy={busy} onClose={() => setConfirm('')} onConfirm={() => void remove(confirm)} />}
      <Panel className="participant-accent-line min-w-0 space-y-3 p-4 sm:p-6"><div className="flex flex-wrap items-baseline justify-between gap-2"><span className="text-sm font-semibold text-text-secondary">Total payable</span><span className="text-3xl font-bold tabular-nums text-primary">{currency.format(cart.totalAmountPaise / 100)}</span></div><Alert tone="info">Online payment is not available yet. New paid registrations are held for 48 hours; check each payment deadline.</Alert>{checkoutError && <ToastFeedback tone="error" message={checkoutError} />}{cart.entries.length > 50 && <Alert tone="info">Checkout supports at most 50 entries at a time.</Alert>}<Button className="w-full sm:w-auto" disabled={busy || Boolean(selectedEntry) || !cart.entries.length || cart.entries.length > 50} onClick={() => void reviewCheckout()}>Review Registration Fees</Button>{activeQuote && <div className="space-y-2 border-t border-border pt-3"><p className="font-semibold">Server-verified total: {currency.format(activeQuote.amountPaise / 100)}</p><p className="text-sm text-text-secondary">Valid until {formatRegistrationDeadline(new Date(activeQuote.expiresAt))}. No payment order created.</p></div>}<Button className="w-full sm:ml-2 sm:w-auto" variant="secondary" disabled>Complete Payment</Button></Panel></div>
    </>}
  </div>
}
