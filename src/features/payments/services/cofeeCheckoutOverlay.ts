import type { CofeeCheckout, CheckoutFailurePayload } from '@cofee/checkout-web-sdk'
import type { SandboxCheckoutSession } from './cofeeParticipantPayment'
import sdkUrl from '@cofee/checkout-web-sdk/dist/cofee-checkout.js?url'

type CheckoutConstructor = typeof CofeeCheckout
let loadPromise: Promise<CheckoutConstructor> | undefined
function getConstructor() {
  // The published 0.3.1 distribution is a classic global script, not an ES module.
  return loadPromise ??= new Promise<CheckoutConstructor>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = sdkUrl
    // We use v1 on purpose: do not restore SDK v2 sessions from browser storage.
    try { localStorage.removeItem('cofee_checkout_upi_session_v2') } catch { /* unavailable storage */ }
    script.onload = () => {
      const ctor = (window as Window & { CofeeCheckout?: CheckoutConstructor }).CofeeCheckout
      if (typeof ctor === 'function') resolve(ctor)
      else { loadPromise = undefined; script.remove(); reject(new Error('Checkout SDK unavailable.')) }
    }
    script.onerror = () => { loadPromise = undefined; script.remove(); reject(new Error('Checkout SDK could not load.')) }
    document.head.append(script)
  })
}

export async function openSandboxCheckout(session: SandboxCheckoutSession, onReturn: (reason: 'success' | 'failure' | 'dismiss') => void) {
  if (session.environment !== 'sandbox') throw new Error('Only sandbox checkout is permitted.')
  const Constructor = await getConstructor()
  let closed = false
  const finish = (reason: 'success' | 'failure' | 'dismiss') => {
    if (closed) return
    closed = true
    checkout.off('payment.failed', failed)
    // The SDK may notify before closing its overlay; don't leave an active checkout on screen.
    checkout.close()
    onReturn(reason)
  }
  // SDK 0.3.1 emits payment.failed *before* deciding whether to tear down
  // its overlay. Its normalized failure event omits the internal stayOpen flag.
  // Wait for that synchronous SDK decision; do not close a retryable checkout.
  let failureSeen = false
  const failed = (response: CheckoutFailurePayload) => {
    failureSeen = true
    if (response.error.code === 'CHECKOUT_OPEN_FAILED') { finish('failure'); return }
    queueMicrotask(() => {
      // This is the overlay ID of the pinned SDK distribution. If removed,
      // terminal failure has already occurred; otherwise the SDK owns retry UI.
      if (!closed && !document.getElementById('cofee-checkout-overlay')) finish('failure')
    })
  }
  const checkout = new Constructor({
    key: session.publishableKey, order_id: session.providerOrderId, environment: 'sandbox', currency: 'INR',
    name: 'Tarang', description: 'Registration fees', handler: () => finish('success'), modal: { ondismiss: () => finish(failureSeen ? 'failure' : 'dismiss') },
  })
  checkout.on('payment.failed', failed)
  checkout.open()
  return () => { closed = true; checkout.off('payment.failed', failed); checkout.close() }
}
