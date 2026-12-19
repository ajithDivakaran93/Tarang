import { ToastProvider } from '@/shared/ui/ToastProvider'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CompanyOnboardingPage } from './CompanyOnboardingPage'
import { AcceptCompanyInvitationPage } from './AcceptCompanyInvitationPage'
import { CompanyDashboardPage } from './CompanyDashboardPage'

const mocks = vi.hoisted(() => ({
  listEmployees: vi.fn(), saveEmployees: vi.fn(), linkEmployee: vi.fn(), listDirectory: vi.fn(), listCompanies: vi.fn(), requestAccount: vi.fn(), acceptInvitation: vi.fn(), snapshot: vi.fn(), listEvents: vi.fn(),
  createInvitation: vi.fn(), revokeInvitation: vi.fn(), verifyAssociate: vi.fn(), previewBatch: vi.fn(), createBatch: vi.fn(),
  updateBatch: vi.fn(), submitBatch: vi.fn(), prepareCheckout: vi.fn(),
}))
vi.mock('../services/employeeRosterService', () => ({employeeRosterService:{list:mocks.listEmployees,save:mocks.saveEmployees,link:mocks.linkEmployee}}))
vi.mock('@/features/auth/hooks/useAuth', () => ({ useAuth: () => ({ session: { status: 'AUTHENTICATED', firebaseUser: { uid: 'owner' } } }) }))
vi.mock('@/features/company/services/companyServiceInstance', () => ({ companyService: { list: mocks.listCompanies } }))
vi.mock('@/features/events/services/eventServiceInstance', () => ({ eventService: { listPublished: mocks.listEvents } }))
vi.mock('../services/companyPortalServiceInstance', () => ({ companyPortalService: {
  listDirectory: mocks.listDirectory, requestAccount: mocks.requestAccount, acceptInvitation: mocks.acceptInvitation, snapshot: mocks.snapshot, createInvitation: mocks.createInvitation,
  revokeInvitation: mocks.revokeInvitation, verifyAssociate: mocks.verifyAssociate, previewBatch: mocks.previewBatch, createBatch: mocks.createBatch,
  updateBatch: mocks.updateBatch, submitBatch: mocks.submitBatch, prepareCheckout: mocks.prepareCheckout,
} }))

function route(path: string, element: React.ReactNode) { return render(<ToastProvider><MemoryRouter initialEntries={[path]}><Routes><Route path="company/editions/:editionId/onboarding" element={element} /><Route path="company/editions/:editionId" element={element} /><Route path="company/invitations/:token" element={element} /></Routes></MemoryRouter></ToastProvider>) }

beforeEach(() => {
  vi.clearAllMocks()
  mocks.listCompanies.mockResolvedValue([{ id: 'company-a', name: 'Active Co', status: 'ACTIVE' }, { id: 'company-b', name: 'Inactive Co', status: 'INACTIVE' }])
  mocks.listEvents.mockResolvedValue([])
  mocks.listEmployees.mockResolvedValue({employees:[],nextCursor:null})
  mocks.listDirectory.mockResolvedValue({ employees: [], registrations: [], nextCursor: null })
  mocks.snapshot.mockResolvedValue({ accounts: [{ editionId: 'edition-a', companyId: 'company-a', companyName: 'Active Co', status: 'APPROVED', requestedByUid: 'owner', approvedByUid: 'admin', reviewedAt: new Date().toISOString(), role: 'COMPANY_ADMIN' }], associates: [], invitations: [], batches: [] })
})

describe('Company Portal pages', () => {
  it('shows only active canonical companies and submits onboarding for the route edition', async () => {
    const user = userEvent.setup(); mocks.requestAccount.mockResolvedValue({ status: 'PENDING' }); route('/company/editions/edition-a/onboarding', <CompanyOnboardingPage />)
    expect(await screen.findByRole('option', { name: 'Active Co' })).toBeInTheDocument(); expect(screen.queryByRole('option', { name: 'Inactive Co' })).not.toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Company'), 'company-a'); await user.click(screen.getByRole('button', { name: 'Submit for admin verification' }))
    expect(mocks.requestAccount).toHaveBeenCalledWith('edition-a', 'company-a'); expect(await screen.findByText(/Tarang administrator must approve/)).toBeInTheDocument()
  })

  it('accepts the route token only through the trusted callable', async () => {
    const user = userEvent.setup(); const token = 'a'.repeat(43); mocks.acceptInvitation.mockResolvedValue({ status: 'ACCEPTED' }); route(`/company/invitations/${token}`, <AcceptCompanyInvitationPage />)
    await user.click(screen.getByRole('button', { name: 'Accept secure invitation' })); expect(mocks.acceptInvitation).toHaveBeenCalledWith(token); expect(await screen.findByText(/still require HR verification/)).toBeInTheDocument()
  })

  it('renders an approved workspace without implying payment or registration success', async () => {
    route('/company/editions/edition-a', <CompanyDashboardPage />)
    expect(await screen.findByRole('heading', { name: 'Active Co' })).toBeInTheDocument(); expect(screen.getByText('Event registrations')).toBeInTheDocument(); expect(screen.getByText(/Payment settlement remains disabled/)).toBeInTheDocument(); expect(screen.queryByText(/payment successful/i)).not.toBeInTheDocument()
  })

  it('keeps the approved workspace accessible when published events fail to load', async () => {
    mocks.listEvents.mockRejectedValueOnce(new Error('unavailable'))
    route('/company/editions/edition-a', <CompanyDashboardPage />)
    expect(await screen.findByRole('heading', { name: 'Active Co' })).toBeInTheDocument()
    expect(await screen.findByText(/Published events could not be loaded/)).toBeInTheDocument()
  })

  it('retries a failed workspace lookup without asking for another approval', async () => {
    const user = userEvent.setup()
    mocks.snapshot.mockRejectedValueOnce(new Error('unavailable'))
    route('/company/editions/edition-a', <CompanyDashboardPage />)
    await user.click(await screen.findByRole('button', { name: 'Retry workspace' }))
    expect(await screen.findByRole('heading', { name: 'Active Co' })).toBeInTheDocument()
  })

  it('does not open an approved account without an active company role', async () => {
    mocks.snapshot.mockResolvedValueOnce({ accounts: [{ companyId: 'company-a', companyName: 'Active Co', status: 'APPROVED', role: null }], associates: [], invitations: [], batches: [] })
    route('/company/editions/edition-a', <CompanyDashboardPage />)
    expect(await screen.findByText(/no active company role/)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Active Co' })).not.toBeInTheDocument()
    expect(mocks.listEvents).not.toHaveBeenCalled()
  })

  it('shows company-linked participants and independent entries without HR invites', async () => {
    const user = userEvent.setup()
    mocks.listDirectory.mockImplementation(async (_edition:string,_company:string,kind:string,cursor:string|null) => kind==='employees'
      ? { employees: cursor ? [{userId:'second',tarangId:'TRG-002',fullName:'Second Employee'}] : [{userId:'owner',tarangId:'TRG-001',fullName:'Company Owner'}], registrations:[], nextCursor:cursor?null:'owner' }
      : { employees:[], registrations:[{id:'reg-1',eventId:'event-a',eventName:'Solo Song',type:'INDIVIDUAL',origin:'PARTICIPANT',participantTarangIds:['TRG-001'],status:'CONFIRMED',paymentStatus:'NOT_REQUIRED',amountPaise:0},{id:'reg-expired',eventId:'expired-event',eventName:'Hidden expired event',type:'INDIVIDUAL',origin:'PARTICIPANT',participantTarangIds:['TRG-001'],status:'EXPIRED',paymentStatus:'EXPIRED',amountPaise:100}], nextCursor:null })
    route('/company/editions/edition-a', <CompanyDashboardPage />)
    await user.click(await screen.findByRole('button',{name:'Employees'}))
    expect(await screen.findByText('Company Owner')).toBeInTheDocument()
    expect(screen.getByText('Second Employee')).toBeInTheDocument()
    expect(screen.queryByRole('button',{name:'Verify'})).not.toBeInTheDocument()
    await user.click(screen.getByRole('button',{name:'Registrations'}))
    expect(await screen.findByText(/Independent registration/)).toBeInTheDocument()
    expect(screen.getByText(/Company Owner · TRG-001/)).toBeInTheDocument()
    expect(screen.getByText(/Independent registration/)).toBeInTheDocument()
    expect(screen.queryByText('Hidden expired event')).not.toBeInTheDocument()
    expect(screen.getByText('1 event entries')).toBeInTheDocument()
    expect(mocks.listDirectory).toHaveBeenCalledWith('edition-a','company-a','employees','owner')
  })

  it('adds a manual employee to the selected company without an account', async()=>{
    const user=userEvent.setup()
    mocks.saveEmployees.mockResolvedValue({created:1,unchanged:0})
    route('/company/editions/edition-a', <CompanyDashboardPage />)
    await user.click(await screen.findByRole('button',{name:'Employees'}))
    await user.type(screen.getByLabelText('Employee name'),'New Employee')
    await user.type(screen.getByLabelText('Employee number'),'e001')
    await user.type(screen.getByLabelText('Mobile number'),'9876543210')
    await user.click(screen.getByRole('button',{name:'Add employee'}))
    expect(mocks.saveEmployees).toHaveBeenCalledWith('edition-a','company-a',[{name:'New Employee',employeeNumber:'E001',mobile:'9876543210'}])
    expect(await screen.findByText('1 added · 0 already in roster')).toBeInTheDocument()
  })

  it('submits a saved draft through the trusted batch callable', async () => {
    const user = userEvent.setup()
    mocks.snapshot.mockResolvedValue({ accounts: [{ editionId: 'edition-a', companyId: 'company-a', companyName: 'Active Co', status: 'APPROVED', requestedByUid: 'owner', approvedByUid: 'admin', reviewedAt: new Date().toISOString(), role: 'HR' }], associates: [], invitations: [], batches: [{ id: 'batch-a', editionId: 'edition-a', companyId: 'company-a', status: 'DRAFT', itemCount: 1, totalAmountPaise: 25000, currency: 'INR', paymentOrderId: null, expiresAt: new Date().toISOString(), registrationIds: [], consentRequiredCount: 0, consentAcceptedCount: 0, consentDeclinedCount: 0, failureReason: null, items: [{ eventId: 'event-a', participantUserIds: ['user-a'], amountPaise: 25000 }] }] })
    mocks.submitBatch.mockResolvedValue({ status: 'AWAITING_CONSENT' })
    route('/company/editions/edition-a', <CompanyDashboardPage />)
    await user.click(await screen.findByRole('button', { name: 'Registrations' })); await user.click(await screen.findByRole('button', { name: 'Submit for consent' }))
    expect(mocks.submitBatch).toHaveBeenCalledWith('edition-a', 'company-a', 'batch-a')
    expect(await screen.findByText(/Consent requests are now visible/)).toBeInTheDocument()
  })

  it('loads and updates only a reviewed draft through the trusted callable', async () => {
    const user = userEvent.setup()
    mocks.listEvents.mockResolvedValue([{ id: 'event-a', name: 'Solo Song', type: 'INDIVIDUAL', minParticipants: 1, maxParticipants: 1 }])
    mocks.snapshot.mockResolvedValue({ accounts: [{ editionId: 'edition-a', companyId: 'company-a', companyName: 'Active Co', status: 'APPROVED', requestedByUid: 'owner', approvedByUid: 'admin', reviewedAt: new Date().toISOString(), role: 'HR' }], associates: [{ editionId: 'edition-a', companyId: 'company-a', userId: 'user-a', fullName: 'Associate A', tarangId: 'TRG27-00001', status: 'VERIFIED', verifiedByUid: 'owner' }], invitations: [], batches: [{ id: 'batch-a', editionId: 'edition-a', companyId: 'company-a', status: 'DRAFT', itemCount: 1, totalAmountPaise: 25000, currency: 'INR', paymentOrderId: null, expiresAt: null, registrationIds: [], consentRequiredCount: 0, consentAcceptedCount: 0, consentDeclinedCount: 0, failureReason: null, items: [{ eventId: 'event-a', participantUserIds: ['user-a'], amountPaise: 25000 }] }] })
    mocks.previewBatch.mockResolvedValue({ editionId: 'edition-a', companyId: 'company-a', currency: 'INR', totalAmountPaise: 25000, items: [{ index: 0, eventId: 'event-a', valid: true, message: null, amountPaise: 25000 }] })
    mocks.updateBatch.mockResolvedValue({ batchId: 'batch-a', status: 'DRAFT' })
    route('/company/editions/edition-a', <CompanyDashboardPage />)
    await user.click(await screen.findByRole('button', { name: 'Registrations' })); await user.click(await screen.findByRole('button', { name: 'Edit draft' }))
    await user.click(screen.getByRole('button', { name: 'Validate batch' }))
    await user.click(await screen.findByRole('button', { name: 'Update reviewed draft' }))
    expect(mocks.updateBatch).toHaveBeenCalledWith({ editionId: 'edition-a', companyId: 'company-a', batchId: 'batch-a', items: [{ eventId: 'event-a', participantUserIds: ['user-a'] }] })
  })
})
