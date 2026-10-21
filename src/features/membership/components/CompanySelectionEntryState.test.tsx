import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Company } from '@/features/company/types/company'
import type { ParticipantRegistrationGateway } from '../services/ParticipantRegistrationService'
import type { CompanyRequest, EditionMembershipContract } from '../types/membership'
import { CompanySelectionEntryState } from './CompanySelectionEntryState'

const membership: EditionMembershipContract = {
  editionId: 'edition-a', userId: 'user-a', tarangId: 'TRG-00001', companyId: 'company-a', companyNameSnapshot: 'Acme Technologies',
}

function company(id: string, name: string): Company {
  return { id, name, normalizedName: name.toLowerCase(), shortName: null, status: 'ACTIVE', website: null, createdAt: new Date(), updatedAt: new Date() }
}

const pendingRequest: CompanyRequest = {
  id: 'request-a', editionId: 'edition-a', userId: 'user-a', requestedName: 'New Company', normalizedRequestedName: 'new company',
  status: 'PENDING', resolutionDecision: null, resolvedCompanyId: null, resolvedAt: null, resolvedByUid: null,
  createdAt: new Date(), updatedAt: new Date(),
}

function gateway(overrides: Partial<ParticipantRegistrationGateway> = {}): ParticipantRegistrationGateway {
  return {
    listActiveCompanies: vi.fn(async () => [company('company-a', 'Acme Technologies'), company('company-b', 'Beta Labs')]),
    getPendingCompanyRequest: vi.fn(async () => null),
    joinEdition: vi.fn(async () => membership),
    submitCompanyRequest: vi.fn(async () => undefined),
    withdrawCompanyRequest: vi.fn(async () => undefined),
    ...overrides,
  }
}

function renderState(registrationService = gateway(), onMembershipRefresh = vi.fn(async () => false)) {
  const result = render(
    <CompanySelectionEntryState
      editionId="edition-a"
      userId="user-a"
      registrationService={registrationService}
      onMembershipRefresh={onMembershipRefresh}
    />,
  )
  return { ...result, registrationService, onMembershipRefresh }
}

describe('CompanySelectionEntryState', () => {
  it('shows active companies, filters them, and supports a native radio selection', async () => {
    const user = userEvent.setup()
    renderState()
    expect(await screen.findByText('Acme Technologies')).toBeInTheDocument()
    await user.type(screen.getByRole('searchbox', { name: 'Search Company Master' }), 'Beta')
    expect(screen.queryByText('Acme Technologies')).not.toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Beta Labs' }))
    expect(screen.getByText('Confirm company')).toBeInTheDocument()
  })

  it('prevents duplicate join submission and refreshes authoritative membership', async () => {
    const user = userEvent.setup()
    let resolveJoin: ((value: EditionMembershipContract) => void) | undefined
    const joinEdition = vi.fn(() => new Promise<EditionMembershipContract>((resolve) => { resolveJoin = resolve }))
    const onMembershipRefresh = vi.fn(async () => true)
    renderState(gateway({ joinEdition }), onMembershipRefresh)
    await user.click(await screen.findByRole('radio', { name: 'Acme Technologies' }))
    const joinButton = screen.getByRole('button', { name: 'Join this edition' })
    await user.click(joinButton)
    await user.click(joinButton)
    expect(joinEdition).toHaveBeenCalledTimes(1)
    resolveJoin?.(membership)
    await waitFor(() => expect(onMembershipRefresh).toHaveBeenCalledTimes(1))
    expect(screen.queryByText('TRG-00001')).not.toBeInTheDocument()
  })

  it('shows callable failure without presenting a successful membership', async () => {
    const user = userEvent.setup()
    renderState(gateway({ joinEdition: vi.fn(async () => { throw new Error('Registration closed while you were confirming.') }) }))
    await user.click(await screen.findByRole('radio', { name: 'Acme Technologies' }))
    await user.click(screen.getByRole('button', { name: 'Join this edition' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Registration closed')
    expect(screen.queryByText('You are registered')).not.toBeInTheDocument()
  })

  it('validates and submits an Other Company request, then shows authoritative pending state', async () => {
    const user = userEvent.setup()
    const getPendingCompanyRequest = vi.fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(pendingRequest)
    const submitCompanyRequest = vi.fn(async () => undefined)
    renderState(gateway({ getPendingCompanyRequest, submitCompanyRequest }))
    await user.click(await screen.findByRole('button', { name: 'Request another company' }))
    await user.click(screen.getByRole('button', { name: 'Submit for review' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Requested company name is required')
    await user.type(screen.getByRole('textbox', { name: 'Company name' }), 'New Company')
    await user.click(screen.getByRole('button', { name: 'Submit for review' }))
    expect(await screen.findByText('Your company request is pending')).toBeInTheDocument()
    expect(submitCompanyRequest).toHaveBeenCalledWith('edition-a', 'New Company')
  })

  it('preserves pending history while withdrawing and returns to selection', async () => {
    const user = userEvent.setup()
    const getPendingCompanyRequest = vi.fn()
      .mockResolvedValue(null)
      .mockResolvedValueOnce(pendingRequest)
    const withdrawCompanyRequest = vi.fn(async () => undefined)
    renderState(gateway({ getPendingCompanyRequest, withdrawCompanyRequest }))
    expect(await screen.findByText('Your company request is pending')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Withdraw request' }))
    await user.click(screen.getByRole('button', { name: 'Confirm withdrawal' }))
    expect(await screen.findByText('Choose your company')).toBeInTheDocument()
    expect(await screen.findByText('Acme Technologies')).toBeInTheDocument()
    expect(withdrawCompanyRequest).toHaveBeenCalledWith('edition-a', 'request-a')
  })

  it('handles a request-resolution race by refreshing membership and never inventing success', async () => {
    const user = userEvent.setup()
    const getPendingCompanyRequest = vi.fn().mockResolvedValue(null)
    const onMembershipRefresh = vi.fn(async () => false)
    renderState(gateway({ getPendingCompanyRequest }), onMembershipRefresh)
    await user.click(await screen.findByRole('button', { name: 'Request another company' }))
    await user.type(screen.getByRole('textbox', { name: 'Company name' }), 'Race Company')
    await user.click(screen.getByRole('button', { name: 'Submit for review' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('request state changed')
    expect(onMembershipRefresh).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('TRG-00001')).not.toBeInTheDocument()
  })

  it('reconciles an approval that races with withdrawal into authoritative membership', async () => {
    const user = userEvent.setup()
    const getPendingCompanyRequest = vi.fn()
      .mockResolvedValueOnce(pendingRequest)
      .mockResolvedValueOnce(null)
    const onMembershipRefresh = vi.fn(async () => true)
    renderState(gateway({
      getPendingCompanyRequest,
      withdrawCompanyRequest: vi.fn(async () => { throw new Error('Request is no longer pending.') }),
    }), onMembershipRefresh)
    await user.click(await screen.findByRole('button', { name: 'Withdraw request' }))
    await user.click(screen.getByRole('button', { name: 'Confirm withdrawal' }))
    await waitFor(() => expect(onMembershipRefresh).toHaveBeenCalledTimes(1))
    expect(screen.queryByText('TRG-00001')).not.toBeInTheDocument()
  })

  it('ignores stale initial responses after edition scope changes', async () => {
    let resolveFirst: ((companies: Company[]) => void) | undefined
    const firstCompanies = new Promise<Company[]>((resolve) => { resolveFirst = resolve })
    const registrationService = gateway({ listActiveCompanies: vi.fn(() => firstCompanies) })
    const { rerender } = render(
      <CompanySelectionEntryState editionId="edition-a" userId="user-a" registrationService={registrationService} onMembershipRefresh={vi.fn(async () => false)} />,
    )
    const nextService = gateway({ listActiveCompanies: vi.fn(async () => [company('company-z', 'Current Edition Company')]) })
    rerender(<CompanySelectionEntryState editionId="edition-b" userId="user-a" registrationService={nextService} onMembershipRefresh={vi.fn(async () => false)} />)
    expect(await screen.findByText('Current Edition Company')).toBeInTheDocument()
    resolveFirst?.([company('company-old', 'Stale Company')])
    await waitFor(() => expect(screen.queryByText('Stale Company')).not.toBeInTheDocument())
  })

  it('renders empty and load-error states without unsafe actions', async () => {
    const { unmount } = renderState(gateway({ listActiveCompanies: vi.fn(async () => []) }))
    expect(await screen.findByText('No active company matches this search.')).toBeInTheDocument()
    unmount()
    renderState(gateway({ listActiveCompanies: vi.fn(async () => { throw new Error('denied') }) }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No registration action was taken')
  })
})
