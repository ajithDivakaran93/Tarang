import { WithdrawalDialog } from '../components/WithdrawalDialog'
import { formatRegistrationDeadline } from '../services/registrationDeadline'
import { ParticipantEditionNav } from '@/features/participant/components/ParticipantEditionNav'
import { useToast } from '@/shared/ui/toastContext'
import { ToastFeedback } from '@/shared/ui/ToastFeedback'
import { useEffect, useRef, useState } from 'react'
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
import { cofeeParticipantPayment, type ParticipantPaymentGateway, type SandboxOrderSummary } from '@/features/payments/services/cofeeParticipantPayment'
import { openSandboxCheckout } from '@/features/payments/services/cofeeCheckoutOverlay'
import type { EventRegistration } from '../types/eventRegistration'

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })

type FeeGateway = Pick<EventRegistrationService, 'listMine' | 'cancel'>

export function RegistrationCartPage({ gateway = eventRegistrationService, payment = cofeeParticipantPayment, openCheckout = openSandboxCheckout }: { gateway?: FeeGateway; payment?: ParticipantPaymentGateway; openCheckout?: typeof openSandboxCheckout } = {}) {
  const { editionId = '' } = useParams()
  const { session } = useAuth()
  if (session.status !== 'AUTHENTICATED') return null
  const uid = session.firebaseUser.uid
  return <CartWorkspace key={editionId + ':' + uid} editionId={editionId} uid={uid} gateway={gateway} payment={payment} openCheckout={openCheckout} />
}

function CartWorkspace({ editionId, uid, gateway, payment, openCheckout }: { editionId: string; uid: string; gateway: FeeGateway; payment: ParticipantPaymentGateway; openCheckout: typeof openSandboxCheckout }) {
  const notify = useToast()
  const [items, setItems] = useState<EventRegistration[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [revision, setRevision] = useState(0)
  const [now, setNow] = useState(() => new Date())
  const [confirm, setConfirm] = useState('')
  const [recoveryConfirm, setRecoveryConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [quote, setQuote] = useState<ParticipantCheckoutQuote | null>(null)
  const [checkoutError, setCheckoutError] = useState('')
  const [paymentEnabled, setPaymentEnabled] = useState(false)
  const [orders, setOrders] = useState<SandboxOrderSummary[]>([])
  const [paymentMessage, setPaymentMessage] = useState('')
  const [checkingPayments, setCheckingPayments] = useState(true)
  const mounted = useRef(true)
  const closeOverlay = useRef<(() => void) | null>(null)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false; closeOverlay.current?.(); closeOverlay.current = null }
  }, [])
  useEffect(() => {
    let active = true
    setCheckingPayments(true)
    void payment.list(editionId).then(result => {
      if (active) { setPaymentEnabled(result.enabled); setOrders(result.orders) }
    }).catch(() => { if (active) { setPaymentEnabled(false); setOrders([]) } })
      .finally(() => { if (active) setCheckingPayments(false) })
    return () => { active = false }
  }, [editionId, payment, revision])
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
  function refresh() { setQuote(null); setCheckoutError(''); setLoading(true); setError(''); setConfirm(''); setRecoveryConfirm(''); setRevision((value) => value + 1) }
  async function reviewCheckout() {
    if (busy || !cart.entries.length || cart.entries.length > 50) return
    setBusy(true); setQuote(null); setCheckoutError('')
    try { setQuote(await prepareParticipantCheckout(editionId, cart.entries.map((entry) => entry.id))); notify('success', 'Registration fees verified.') }
    catch { setCheckoutError('Registration fees could not be verified. Refresh and try again.') }
    finally { setBusy(false) }
  }
  function recordOrder(order: SandboxOrderSummary) {
    setOrders(previous => [order, ...previous.filter(item => item.id !== order.id)])
  }
  function reportOrder(order: SandboxOrderSummary) {
    if (order.status === 'PAID') { setPaymentMessage('Payment verified. Your registrations are confirmed.'); notify('success', 'Payment verified.'); refresh() }
    else if (order.status === 'REFUND_PENDING') { setPaymentMessage('Payment received after registration expiry. Contact the organizers for reconciliation.'); refresh() }
    else setPaymentMessage('Payment not confirmed yet. Check the status before trying again.')
  }
  async function verifyOrder(orderId: string, reason?: 'success' | 'failure' | 'dismiss') {
    try {
      const result = await payment.action({ editionId, action: 'check', orderId })
      if (mounted.current) {
        recordOrder(result.order); reportOrder(result.order)
        if (result.order.status !== 'PAID' && result.order.status !== 'REFUND_PENDING') {
          if (reason === 'dismiss') setPaymentMessage('Checkout closed. No payment confirmed. Resume the same order or check its status.')
          if (reason === 'failure') setPaymentMessage('Checkout did not complete. Check the order status before resuming.')
          refresh()
        }
      }
    } catch { if (mounted.current) setPaymentMessage('Verification unavailable. Check payment status again; do not create another payment.') }
    finally { if (mounted.current) setBusy(false) }
  }
  async function beginPayment(orderId?: string, recover = false) {
    if (busy || !paymentEnabled || checkingPayments || (!orderId && !activeQuote)) return
    setBusy(true); setCheckoutError(''); setPaymentMessage('')
    try {
      const result = await payment.action(orderId ? (recover ? { editionId, action: 'recover', orderId, confirmedAbsent: true } : { editionId, action: 'resume', orderId }) : { editionId, action: 'create', registrationIds: cart.entries.map(entry => entry.id) })
      if (!mounted.current) return
      recordOrder(result.order); setQuote(null)
      if (!result.checkout) {
        reportOrder(result.order)
        if (result.verificationPending && !['PAID', 'REFUND_PENDING'].includes(result.order.status)) {
          setPaymentMessage('Cofee checkout is not available for this order yet. Gateway verification is pending. Check payment status again; do not create another payment for these entries.')
        }
        refresh(); setBusy(false); return
      }
      let returned = false
      const close = await openCheckout(result.checkout, (reason) => {
        returned = true
        if (mounted.current) { closeOverlay.current = null; void verifyOrder(result.order.id, reason) }
      })
      if (mounted.current && !returned) closeOverlay.current = close
      else if (!mounted.current) close()
    } catch {
      if (mounted.current) { refresh(); setCheckoutError(recover ? 'Recovery could not be verified. Check payment status; do not repeat payment.' : 'Checkout could not open. Recover any existing order before retrying.'); setBusy(false) }
    }
  }
  async function remove(id: string) {
    if (busy || !cart.entries.some((entry) => entry.id === id && entry.initiatorUserId === uid)) return
    setBusy(true); setActionError(''); setQuote(null); setCheckoutError('')
    try { const result = await gateway.cancel(editionId, id); setItems((old) => old.map((entry) => entry.id === id ? result : entry)); notify('success', 'Registration withdrawn.'); refresh() }
    catch (cause) { setActionError(eventRegistrationErrorMessage(cause)) }
    finally { setBusy(false); setConfirm('') }
  }
  const linkedEntries = buildRegistrationCart(items, editionId, uid, now, true).entries.filter(entry => entry.paymentOrderId !== null)
  return <div className="space-y-4 sm:space-y-6">
    <h1 className="text-2xl font-bold tracking-tight text-primary sm:text-3xl">Registration Fees</h1>
    <ParticipantEditionNav editionId={editionId} current="fees" feeCount={loading ? undefined : cart.entries.length + linkedEntries.length}/>
    <p className="text-sm leading-6 text-text-secondary">Company-paid entries are handled by your company.</p>
    {error && <Alert tone="error">{error}</Alert>}{actionError && <ToastFeedback tone="error" message={actionError} />}
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold text-primary">Pending entries ({loading ? "…" : cart.entries.length})</h2><Button variant="secondary" disabled={loading || busy} onClick={refresh}>Refresh</Button></div>
    {loading ? <LoadingIndicator label="Loading registrations" /> : !error && <>
      <div className="mx-auto max-w-4xl space-y-3">
      {cart.entries.length === 0 ? <Panel className="p-5">{linkedEntries.length ? "No additional registrations awaiting payment." : "No registrations awaiting payment."} <Link className="font-bold text-primary underline" to={'/editions/' + editionId + '/events'}>Explore events</Link>.</Panel> : <ul aria-label="Itemized registration fees" className="divide-y divide-border rounded-xl border border-border bg-surface px-4 sm:px-6">
      {cart.entries.map(entry => <li key={entry.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 py-3">
        <Link className="min-w-0 break-words font-semibold leading-snug text-primary hover:underline" to={'/participant/editions/' + editionId + '/registrations/' + entry.id}>{entry.eventNameSnapshot}</Link>
        <span className="whitespace-nowrap text-right font-bold tabular-nums text-primary">{currency.format(entry.amountPaise / 100)}</span>
        <p className="col-span-2 text-xs leading-5 text-text-secondary">{entry.type === 'GROUP' ? 'Group' : 'Solo'} · Payment due {formatRegistrationDeadline(entry.expiresAt)}</p>
        {entry.initiatorUserId === uid && <button type="button" className="col-span-2 justify-self-start min-h-11 text-sm font-semibold text-text-secondary underline-offset-4 hover:underline" disabled={busy || Boolean(selectedEntry)} aria-label={"Withdraw " + entry.eventNameSnapshot} onClick={() => setConfirm(entry.id)}>Withdraw</button>}
      </li>)}
      </ul>}
      {selectedEntry && <WithdrawalDialog eventName={selectedEntry.eventNameSnapshot} busy={busy} onClose={() => setConfirm('')} onConfirm={() => void remove(confirm)} />}
      <Panel className="participant-accent-line min-w-0 space-y-3 p-4 sm:p-6"><div className="flex flex-wrap items-baseline justify-between gap-2"><span className="text-sm font-semibold text-text-secondary">{linkedEntries.length ? "New fees payable" : "Total payable"}</span><span className="text-3xl font-bold tabular-nums text-primary">{currency.format(cart.totalAmountPaise / 100)}</span></div><Alert tone="info">{paymentEnabled ? 'Sandbox checkout only. No live payments. Verify the fees before paying.' : 'Online payment is not available yet. New paid registrations are held for 48 hours; check each payment deadline.'}</Alert>{checkoutError && <ToastFeedback tone="error" message={checkoutError} />}{cart.entries.length > 50 && <Alert tone="info">Checkout supports at most 50 entries at a time.</Alert>}<Button className="w-full sm:w-auto" disabled={busy || Boolean(selectedEntry) || !cart.entries.length || cart.entries.length > 50} onClick={() => void reviewCheckout()}>Review Registration Fees</Button>{activeQuote && <div className="space-y-2 border-t border-border pt-3"><p className="font-semibold">Server-verified total: {currency.format(activeQuote.amountPaise / 100)}</p><p className="text-sm text-text-secondary">Valid until {formatRegistrationDeadline(new Date(activeQuote.expiresAt))}. No payment order created.</p></div>}{paymentEnabled ? <Button className="w-full sm:ml-2 sm:w-auto" disabled={busy || checkingPayments || Boolean(selectedEntry) || !activeQuote} onClick={() => void beginPayment()}>Pay Now</Button> : <Button className="w-full sm:ml-2 sm:w-auto" variant="secondary" disabled>Complete Payment</Button>}</Panel>
      {paymentMessage && <Alert tone="info">{paymentMessage}</Alert>}
      {orders.filter(order => order.status !== 'PAID').map(order => <Panel key={order.id} className="space-y-2 p-4 sm:p-6">
        <div className="flex flex-wrap justify-between gap-2"><h2 className="font-bold text-primary">Payment order · {order.registrationIds.length} {order.registrationIds.length === 1 ? 'entry' : 'entries'}</h2><span className="font-bold tabular-nums">{currency.format(order.amountPaise / 100)}</span></div>
        <ul className="text-sm text-text-secondary">{order.registrationIds.map(id => items.find(entry => entry.id === id)).filter(entry => entry !== undefined).map(entry => <li key={entry.id}>{entry.eventNameSnapshot}</li>)}</ul>
        <p className="text-sm text-text-secondary">{order.status === 'REFUND_PENDING' ? 'Reconciliation needed. Contact the organizers.' : Date.parse(order.expiresAt) <= now.getTime() ? 'Payment deadline passed. Check status if you already paid.' : order.status === 'PENDING' ? 'Awaiting payment' : 'Order verification pending'}</p>
        {order.status !== 'REFUND_PENDING' && <div className="flex flex-wrap gap-2"><Button variant="secondary" disabled={busy || checkingPayments || !paymentEnabled} onClick={() => { setBusy(true); void verifyOrder(order.id) }}>Check payment status</Button>{Date.parse(order.expiresAt) > now.getTime() && <Button disabled={busy || checkingPayments || !paymentEnabled} onClick={() => void beginPayment(order.id)}>Resume payment</Button>}</div>}
        {order.recoveryAvailable && Date.parse(order.expiresAt) > now.getTime() && (recoveryConfirm === order.id
          ? <div className="space-y-2 rounded-lg border border-border p-3"><p className="break-all text-sm">Sandbox reference: {order.id}</p><p className="text-sm">Only continue if you checked the Cofee sandbox dashboard and confirmed that no order or payment exists for this exact reference. One recovery attempt is allowed.</p><div className="flex flex-wrap gap-2"><Button variant="secondary" disabled={busy} onClick={() => setRecoveryConfirm('')}>Cancel</Button><Button disabled={busy || checkingPayments || !paymentEnabled} onClick={() => { setRecoveryConfirm(''); void beginPayment(order.id, true) }}>Confirm sandbox recovery</Button></div></div>
          : <Button variant="secondary" disabled={busy || checkingPayments || !paymentEnabled} onClick={() => setRecoveryConfirm(order.id)}>Recover missing sandbox order</Button>)}
      </Panel>)}
      {linkedEntries.some(entry => !orders.some(order => order.id === entry.paymentOrderId)) && <Alert tone="info">Some registrations have an existing payment order. Refresh to recover it or contact the organizers. Do not pay again.</Alert>}
      </div>
    </>}
  </div>
}
