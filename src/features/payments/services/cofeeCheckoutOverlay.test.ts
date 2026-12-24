import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CheckoutFailureHandler, CofeeCheckoutOptions } from '@cofee/checkout-web-sdk'

const session = { environment: 'sandbox' as const, providerOrderId: 'sandbox-order', publishableKey: 'test-publishable' }
let sdk: FakeCheckout
function captureSdk(instance: FakeCheckout) { sdk = instance }
class FakeCheckout {
  constructor(private options: CofeeCheckoutOptions) { captureSdk(this) }
  failure?: CheckoutFailureHandler
  overlay?: HTMLDivElement
  on(_event: string, handler: CheckoutFailureHandler) { this.failure = handler }
  off() { this.failure = undefined }
  open() {
    this.overlay = document.createElement('div')
    this.overlay.id = 'cofee-checkout-overlay'
    document.body.append(this.overlay)
  }
  close = vi.fn(() => { this.overlay?.remove(); this.options.modal?.ondismiss?.() })
  fail(stayOpen: boolean, code = 'PAYMENT_FAILED') {
    // Mirror the pinned SDK: dispatch callback before the teardown decision.
    this.failure?.({ error: { code, description: 'Test failure' } })
    if (!stayOpen) this.overlay?.remove()
  }
  succeed() { this.options.handler?.({ order_id: session.providerOrderId, intent_id: 'intent', amount: '2', status: 'success' }) }
}
async function start() {
  const { openSandboxCheckout } = await import('./cofeeCheckoutOverlay')
  const onReturn = vi.fn()
  return { close: await openSandboxCheckout(session, onReturn), onReturn }
}
beforeEach(() => {
  vi.resetModules()
  vi.stubGlobal('CofeeCheckout', FakeCheckout)
  const append = document.head.append.bind(document.head)
  vi.spyOn(document.head, 'append').mockImplementation((...nodes) => {
    append(...nodes)
    for (const node of nodes) if (node instanceof HTMLScriptElement) node.dispatchEvent(new Event('load'))
  })
})
afterEach(() => {
  document.getElementById('cofee-checkout-overlay')?.remove()
  document.head.querySelectorAll('script[src*="cofee-checkout"]').forEach(script => script.remove())
  vi.unstubAllGlobals()
})
describe('Cofee checkout overlay lifecycle', () => {
  it('keeps retryable failure open and reports subsequent success only once', async () => {
    const { onReturn } = await start()
    sdk.fail(true)
    await Promise.resolve()
    expect(sdk.close).not.toHaveBeenCalled()
    expect(onReturn).not.toHaveBeenCalled()
    expect(sdk.overlay?.isConnected).toBe(true)
    sdk.succeed()
    expect(onReturn).toHaveBeenCalledExactlyOnceWith('success')
    expect(sdk.overlay?.isConnected).toBe(false)
  })
  it('returns terminal failure once after the SDK tears down its overlay', async () => {
    const { onReturn } = await start()
    sdk.fail(false)
    await Promise.resolve()
    expect(onReturn).toHaveBeenCalledExactlyOnceWith('failure')
  })
  it('returns after user dismisses a retryable failure', async () => {
    const { onReturn } = await start()
    sdk.fail(true)
    await Promise.resolve()
    sdk.close()
    expect(onReturn).toHaveBeenCalledExactlyOnceWith('failure')
  })
  it('handles SDK open failure and suppresses callbacks from navigation cleanup', async () => {
    const { onReturn } = await start()
    sdk.fail(true, 'CHECKOUT_OPEN_FAILED')
    expect(onReturn).toHaveBeenCalledExactlyOnceWith('failure')
    const next = await start()
    next.close()
    expect(next.onReturn).not.toHaveBeenCalled()
  })
  it('reports normal user dismissal once', async () => {
    const { onReturn } = await start()
    sdk.close()
    expect(onReturn).toHaveBeenCalledExactlyOnceWith('dismiss')
  })
})
