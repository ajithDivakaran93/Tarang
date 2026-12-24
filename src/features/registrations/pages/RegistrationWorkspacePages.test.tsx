import type { User } from 'firebase/auth'
import { Timestamp } from 'firebase/firestore'
import type { ReactNode } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/features/auth/context/AuthContext'
import type { GlobalUser } from '@/features/auth/types/globalUser'
import type { EventRegistration } from '../types/eventRegistration'
import { EventRegistrationDetailPage } from './EventRegistrationDetailPage'
import { RegistrationCartPage } from './RegistrationCartPage'
import { prepareParticipantCheckout } from '@/features/payments/services/participantCheckoutService'
import type { SandboxOrderSummary, ParticipantPaymentGateway } from '@/features/payments/services/cofeeParticipantPayment'
import { MyEventRegistrationsPage } from './MyEventRegistrationsPage'

vi.mock('@/features/payments/services/participantCheckoutService', () => ({ prepareParticipantCheckout: vi.fn() }))
const disabledPayment: ParticipantPaymentGateway = { list: async () => ({ enabled: false, orders: [] }), action: vi.fn() }

const firebaseUser = { uid: 'user-a', phoneNumber: '+919876543210' } as User
const globalUser: GlobalUser = { uid: 'user-a', mobileE164: '+919876543210', mobileVerified: true, fullName: 'Participant One', email: null, status: 'ACTIVE', profileCompleted: true, createdAt: Timestamp.now(), updatedAt: Timestamp.now() }
function registration(overrides: Partial<EventRegistration> = {}): EventRegistration { return { id: 'registration-a', editionId: 'edition-a', eventId: 'event-a', eventCodeSnapshot: 'solo-song', eventNameSnapshot: 'Solo Song', type: 'INDIVIDUAL', participantIds: ['user-a'], participantTarangIds: ['TRG26-00001'], confirmedParticipantIds: ['user-a'], pendingParticipantIds: [], initiatorUserId: 'user-a', companyId: 'company-a', companyNameSnapshot: 'Example Company', origin: 'PARTICIPANT', paymentResponsibility: { type: 'PARTICIPANT', userId: 'user-a', companyId: null, batchId: null }, paymentOrderId: null, amountPaise: 25000, currency: 'INR', status: 'PENDING_PAYMENT', paymentStatus: 'PENDING', idempotencyKey: 'request-1234567890', expiresAt: new Date(Date.now() + 60_000), cancelledAt: null, cancelledByUid: null, createdAt: new Date(), updatedAt: new Date(), ...overrides } }
function context(children: ReactNode) { return <AuthContext.Provider value={{ session: { status: 'AUTHENTICATED', firebaseUser, globalUser }, logout: vi.fn(), completeProfile: vi.fn() }}>{children}</AuthContext.Provider> }

describe('registration workspace pages', () => {
  // jsdom lacks native modal methods; emulate only the open state for interaction assertions.
  beforeEach(() => {
    Object.defineProperties(HTMLDialogElement.prototype, {
      showModal: { configurable: true, value(this: HTMLDialogElement) { this.setAttribute('open', '') } },
      close: { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute('open') } },
    })
  })
  afterEach(() => {
    Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal')
    Reflect.deleteProperty(HTMLDialogElement.prototype, 'close')
  })

  it('shows compact fees and confirms the named withdrawal before refreshing totals', async () => {
    const user = userEvent.setup()
    const item = registration()
    const group = registration({ id: 'group', type: 'GROUP', eventNameSnapshot: 'Group dance', amountPaise: 200 })
    const cancelled = { ...item, status: 'CANCELLED' as const }
    const gateway = { listMine: vi.fn().mockResolvedValueOnce([item, group]).mockResolvedValue([cancelled, group]), cancel: vi.fn(async () => cancelled) }
    render(context(<MemoryRouter initialEntries={['/participant/editions/edition-a/cart']}><Routes><Route path="/participant/editions/:editionId/cart" element={<RegistrationCartPage gateway={gateway} payment={disabledPayment} />} /></Routes></MemoryRouter>))
    expect(await screen.findByRole('heading', { name: 'Registration Fees' })).toBeInTheDocument()
    expect(await screen.findByText('₹252.00')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Withdraw Solo Song' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Solo Song')
    expect(gateway.cancel).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Keep registration' }))
    expect(gateway.cancel).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Withdraw Solo Song' }))
    await user.click(screen.getByRole('button', { name: 'Confirm withdrawal' }))
    expect(gateway.cancel).toHaveBeenCalledWith('edition-a', 'registration-a')
    expect(await screen.findByRole('heading', { name: 'Pending entries (1)' })).toBeInTheDocument()
    expect(screen.queryByText('Solo Song')).not.toBeInTheDocument()
    expect(screen.getAllByText('₹2.00')).toHaveLength(2)
  })

  it('explains why an unverified existing order cannot open checkout', async () => {
    const user = userEvent.setup()
    const orderId = 'a'.repeat(64)
    const entry = registration({ paymentOrderId: orderId })
    const order: SandboxOrderSummary = { id: orderId, registrationIds: [entry.id], amountPaise: entry.amountPaise, currency: 'INR', status: 'CREATE_UNCERTAIN', expiresAt: entry.expiresAt!.toISOString(), createdAt: new Date().toISOString() }
    const action = vi.fn<ParticipantPaymentGateway['action']>().mockResolvedValue({ enabled: true, order, checkout: null, verificationPending: true })
    const payment: ParticipantPaymentGateway = { list: async () => ({ enabled: true, orders: [order] }), action }
    const openCheckout = vi.fn()
    render(context(<MemoryRouter initialEntries={['/participant/editions/edition-a/cart']}><Routes><Route path="/participant/editions/:editionId/cart" element={<RegistrationCartPage gateway={{ listMine: async () => [entry], cancel: vi.fn() }} payment={payment} openCheckout={openCheckout}/>} /></Routes></MemoryRouter>))
    await user.click(await screen.findByRole('button', { name: 'Resume payment' }))
    expect(await screen.findByText(/Cofee checkout is not available for this order yet/)).toBeInTheDocument()
    expect(action).toHaveBeenCalledWith({ action: 'resume', editionId: 'edition-a', orderId })
    expect(openCheckout).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Recover missing sandbox order' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pay Now' })).toBeDisabled()
  })

  it('requires explicit confirmation before organizer sandbox recovery', async () => {
    const user = userEvent.setup()
    const orderId = 'a'.repeat(64)
    const entry = registration({ paymentOrderId: orderId })
    const order: SandboxOrderSummary = { id: orderId, registrationIds: [entry.id], amountPaise: entry.amountPaise, currency: 'INR', status: 'CREATE_UNCERTAIN', expiresAt: entry.expiresAt!.toISOString(), createdAt: new Date().toISOString(), recoveryAvailable: true }
    const action = vi.fn<ParticipantPaymentGateway['action']>().mockResolvedValue({ enabled: true, order: { ...order, recoveryAvailable: false }, checkout: null, verificationPending: true })
    const payment: ParticipantPaymentGateway = { list: async () => ({ enabled: true, orders: [order] }), action }
    render(context(<MemoryRouter initialEntries={['/participant/editions/edition-a/cart']}><Routes><Route path="/participant/editions/:editionId/cart" element={<RegistrationCartPage gateway={{ listMine: async () => [entry], cancel: vi.fn() }} payment={payment} />} /></Routes></MemoryRouter>))
    await user.click(await screen.findByRole('button', { name: 'Recover missing sandbox order' }))
    expect(action).not.toHaveBeenCalled()
    expect(screen.getByText(/Sandbox reference:/)).toHaveTextContent(orderId)
    await user.click(screen.getByRole('button', { name: 'Confirm sandbox recovery' }))
    expect(action).toHaveBeenCalledWith({ action: 'recover', editionId: 'edition-a', orderId, confirmedAbsent: true })
  })

  it('opens sandbox checkout and checks backend status rather than trusting SDK success', async () => {
    const user = userEvent.setup()
    const entry = registration()
    const order: SandboxOrderSummary = { id: 'a'.repeat(64), registrationIds: [entry.id], amountPaise: entry.amountPaise, currency: 'INR', status: 'PENDING', expiresAt: entry.expiresAt!.toISOString(), createdAt: new Date().toISOString() }
    vi.mocked(prepareParticipantCheckout).mockResolvedValue({ editionId: entry.editionId, items: [{ registrationId: entry.id, eventId: entry.eventId, eventName: entry.eventNameSnapshot, amountPaise: entry.amountPaise }], amountPaise: entry.amountPaise, currency: 'INR', expiresAt: order.expiresAt, quoteId: 'quote', paymentEnabled: false, paymentOrderId: null })
    const checkout = { providerOrderId: 'cofee-order', publishableKey: 'public-test', environment: 'sandbox' as const }
    const action = vi.fn<ParticipantPaymentGateway['action']>().mockResolvedValueOnce({ enabled: true, order, checkout, verificationPending: false }).mockResolvedValueOnce({ enabled: true, order, checkout: null, verificationPending: true })
    const payment: ParticipantPaymentGateway = { list: async () => ({ enabled: true, orders: [] }), action }
    const openCheckout = vi.fn(async (_session: typeof checkout, onReturn: (reason: 'success' | 'failure' | 'dismiss') => void) => { onReturn('success'); return () => {} })
    render(context(<MemoryRouter initialEntries={['/participant/editions/edition-a/cart']}><Routes><Route path="/participant/editions/:editionId/cart" element={<RegistrationCartPage gateway={{ listMine: async () => [entry], cancel: vi.fn() }} payment={payment} openCheckout={openCheckout} />} /></Routes></MemoryRouter>))
    await user.click(await screen.findByRole('button', { name: 'Review Registration Fees' }))
    await user.click(await screen.findByRole('button', { name: 'Pay Now' }))
    expect(openCheckout).toHaveBeenCalledWith(checkout, expect.any(Function))
    expect(action).toHaveBeenCalledWith({ action: 'check', editionId: entry.editionId, orderId: order.id })
    expect(await screen.findByText('Payment not confirmed yet. Check the status before trying again.')).toBeInTheDocument()
    expect(screen.queryByText(/Payment verified/)).not.toBeInTheDocument()
  })

  it('transitions from loading to the empty My Events state', async () => {
    let resolve!: (value: EventRegistration[]) => void; const pending = new Promise<EventRegistration[]>((done) => { resolve = done })
    render(context(<MemoryRouter initialEntries={['/participant/editions/edition-a/events']}><Routes><Route path="/participant/editions/:editionId/events" element={<MyEventRegistrationsPage registrationReader={{ listMine: () => pending }} />} /></Routes></MemoryRouter>))
    expect(screen.getByText('Loading your event registrations')).toBeInTheDocument(); resolve([])
    expect(await screen.findByText('No event registrations yet')).toBeInTheDocument()
  })

  it('omits expired registrations even when returned by an older reader', async () => {
    render(context(<MemoryRouter initialEntries={['/participant/editions/edition-a/events']}><Routes><Route path="/participant/editions/:editionId/events" element={<MyEventRegistrationsPage registrationReader={{ listMine: async () => [registration({status:'EXPIRED',eventNameSnapshot:'Hidden entry'})] }} />} /></Routes></MemoryRouter>))
    expect(await screen.findByText('No event registrations yet')).toBeInTheDocument()
    expect(screen.queryByText('Hidden entry')).not.toBeInTheDocument()
  })

  it('treats an expired direct registration link as unavailable', async () => {
    const expired = registration({status:'EXPIRED'})
    const gateway = { listMine: async () => [expired], respond: vi.fn(async () => expired), cancel: vi.fn(async () => expired) }
    render(context(<MemoryRouter initialEntries={['/participant/editions/edition-a/registrations/registration-a']}><Routes><Route path="/participant/editions/:editionId/registrations/:registrationId" element={<EventRegistrationDetailPage registrationGateway={gateway} />} /></Routes></MemoryRouter>))
    expect(await screen.findByText('This registration is unavailable.')).toBeInTheDocument()
    expect(screen.queryByText('Solo Song')).not.toBeInTheDocument()
  })

  it('presents a safe My Events error state', async () => {
    render(context(<MemoryRouter initialEntries={['/participant/editions/edition-a/events']}><Routes><Route path="/participant/editions/:editionId/events" element={<MyEventRegistrationsPage registrationReader={{ listMine: async () => { throw new Error('offline') } }} />} /></Routes></MemoryRouter>))
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be loaded')
  })

  it('shows paid entries as pending and never as paid success', async () => {
    const item = registration(); const gateway = { listMine: async () => [item], respond: vi.fn(async () => item), cancel: vi.fn(async () => item) }
    render(context(<MemoryRouter initialEntries={['/participant/editions/edition-a/registrations/registration-a']}><Routes><Route path="/participant/editions/:editionId/registrations/:registrationId" element={<EventRegistrationDetailPage registrationGateway={gateway} />} /></Routes></MemoryRouter>))
    expect(await screen.findByText('Payment pending')).toBeInTheDocument(); expect(screen.getByText(/Review your payment options/)).toBeInTheDocument(); expect(screen.queryByText(/payment successful/i)).not.toBeInTheDocument()
  })

  it('lets only an invited participant explicitly accept a group entry', async () => {
    const user = userEvent.setup(); const invited = registration({ type: 'GROUP', participantIds: ['user-a', 'user-b'], participantTarangIds: ['TRG26-00001', 'TRG26-00002'], confirmedParticipantIds: ['user-b'], pendingParticipantIds: ['user-a'], initiatorUserId: 'user-b', status: 'PENDING_MEMBER_CONFIRMATION', paymentStatus: 'NOT_REQUIRED', amountPaise: 0 })
    const confirmed = { ...invited, status: 'CONFIRMED' as const, confirmedParticipantIds: ['user-a', 'user-b'], pendingParticipantIds: [], expiresAt: null }
    const gateway = { listMine: async () => [invited], respond: vi.fn(async () => confirmed), cancel: vi.fn(async () => invited) }
    render(context(<MemoryRouter initialEntries={['/participant/editions/edition-a/registrations/registration-a']}><Routes><Route path="/participant/editions/:editionId/registrations/:registrationId" element={<EventRegistrationDetailPage registrationGateway={gateway} />} /></Routes></MemoryRouter>))
    await user.click(await screen.findByRole('button', { name: 'Accept entry' })); expect(gateway.respond).toHaveBeenCalledWith('edition-a', 'registration-a', 'ACCEPT', 'PARTICIPANT'); expect(await screen.findByText('Confirmed')).toBeInTheDocument()
  })

  it('routes company-origin consent through the dedicated trusted callable boundary', async () => {
    const user = userEvent.setup(); const invited = registration({ origin: 'COMPANY', type: 'INDIVIDUAL', participantIds: ['user-a'], participantTarangIds: ['TRG26-00001'], confirmedParticipantIds: [], pendingParticipantIds: ['user-a'], initiatorUserId: 'hr-user', status: 'PENDING_MEMBER_CONFIRMATION', paymentStatus: 'NOT_STARTED', amountPaise: 25000, paymentResponsibility: { type: 'COMPANY', userId: null, companyId: 'company-a', batchId: 'batch-a' } })
    const accepted = { ...invited, status: 'PENDING_PAYMENT' as const, paymentStatus: 'PENDING' as const, confirmedParticipantIds: ['user-a'], pendingParticipantIds: [] }
    const gateway = { listMine: async () => [invited], respond: vi.fn(async () => accepted), cancel: vi.fn(async () => invited) }
    render(context(<MemoryRouter initialEntries={['/participant/editions/edition-a/registrations/registration-a']}><Routes><Route path="/participant/editions/:editionId/registrations/:registrationId" element={<EventRegistrationDetailPage registrationGateway={gateway} />} /></Routes></MemoryRouter>))
    await user.click(await screen.findByRole('button', { name: 'Accept entry' })); expect(gateway.respond).toHaveBeenCalledWith('edition-a', 'registration-a', 'ACCEPT', 'COMPANY'); expect(await screen.findByText('Payment pending')).toBeInTheDocument(); expect(screen.getByText(/company is responsible/)).toBeInTheDocument()
  })
})
