import type { User } from 'firebase/auth'
import { Timestamp } from 'firebase/firestore'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/features/auth/context/AuthContext'
import type { GlobalUser } from '@/features/auth/types/globalUser'
import { DEFAULT_EDITION_FEATURE_FLAGS, type Edition } from '@/features/editions/types/edition'
import type { FestivalEvent } from '@/features/events/types/event'
import type { EditionMembership } from '@/features/membership/types/membership'
import type { EventRegistration } from '../types/eventRegistration'
import { EventRegistrationPage } from './EventRegistrationPage'

const firebaseUser = { uid: 'user-a', phoneNumber: '+919876543210' } as User
const globalUser: GlobalUser = { uid: 'user-a', mobileE164: '+919876543210', mobileVerified: true, fullName: 'Participant One', email: null, status: 'ACTIVE', profileCompleted: true, createdAt: Timestamp.now(), updatedAt: Timestamp.now() }
const edition: Edition = { id: 'edition-a', name: 'Tarang', code: 'tarang', seasonLabel: null, status: 'REGISTRATION_OPEN', startDate: null, endDate: null, registrationOpenAt: null, registrationCloseAt: null, isPublic: true, isFeatured: true, branding: { title: null, subtitle: null, logoUrl: null }, featureFlags: { ...DEFAULT_EDITION_FEATURE_FLAGS }, createdAt: new Date(), updatedAt: new Date() }
const membership: EditionMembership = { editionId: 'edition-a', userId: 'user-a', tarangId: 'TRG26-00001', companyId: 'company-a', companyNameSnapshot: 'Example Company', createdAt: new Date(), updatedAt: new Date() }
function event(type: 'INDIVIDUAL' | 'GROUP'): FestivalEvent { const now = Date.now(); return { id: 'event-a', editionId: 'edition-a', name: type === 'GROUP' ? 'Group Dance' : 'Solo Song', code: 'event-code', category: 'Arts', type, mode: 'LIVE', description: 'Description', rules: 'Rules', eligibility: 'Edition members', minParticipants: type === 'GROUP' ? 2 : 1, maxParticipants: type === 'GROUP' ? 5 : 1, maxEntriesPerParticipant: 1, maxEntriesPerCompany: 5, capacity: 20, feeAmountPaise: 0, currency: 'INR', registrationOpenAt: new Date(now - 1000), registrationCloseAt: new Date(now + 60_000), startsAt: new Date(now + 120_000), endsAt: new Date(now + 180_000), venue: 'Stage', judgingCriteria: ['Skill'], prizes: [{ position: 1, label: 'First', points: 10 }], status: 'PUBLISHED', publishedAt: new Date(), createdAt: new Date(), updatedAt: new Date() } }
function registration(type: 'INDIVIDUAL' | 'GROUP'): EventRegistration { return { id: 'registration-a', editionId: 'edition-a', eventId: 'event-a', eventCodeSnapshot: 'event-code', eventNameSnapshot: type === 'GROUP' ? 'Group Dance' : 'Solo Song', type, participantIds: type === 'GROUP' ? ['user-a', 'user-b'] : ['user-a'], participantTarangIds: type === 'GROUP' ? ['TRG26-00001', 'TRG26-00002'] : ['TRG26-00001'], confirmedParticipantIds: ['user-a'], pendingParticipantIds: type === 'GROUP' ? ['user-b'] : [], initiatorUserId: 'user-a', companyId: 'company-a', companyNameSnapshot: 'Example Company', origin: 'PARTICIPANT', paymentResponsibility: { type: 'PARTICIPANT', userId: 'user-a', companyId: null, batchId: null }, paymentOrderId: null, amountPaise: 0, currency: 'INR', status: type === 'GROUP' ? 'PENDING_MEMBER_CONFIRMATION' : 'CONFIRMED', paymentStatus: 'NOT_REQUIRED', idempotencyKey: 'request-1234567890', expiresAt: type === 'GROUP' ? new Date(Date.now() + 1000) : null, cancelledAt: null, cancelledByUid: null, createdAt: new Date(), updatedAt: new Date() } }

function renderPage(type: 'INDIVIDUAL' | 'GROUP', ownMembership: EditionMembership | null = membership, shared = false) {
  const gateway = { createIndividual: vi.fn(async () => registration('INDIVIDUAL')), createGroup: vi.fn(async () => registration('GROUP')), createCoordinatorGroup: vi.fn(async () => ({...registration('GROUP'), participantIds:['user-a'], participantTarangIds:['TRG26-00001'], confirmedParticipantIds:['user-a'], pendingParticipantIds:[], status:'CONFIRMED' as const, expiresAt:null})) }
  render(<AuthContext.Provider value={{ session: { status: 'AUTHENTICATED', firebaseUser, globalUser }, logout: vi.fn(), completeProfile: vi.fn() }}><MemoryRouter initialEntries={[{ pathname: '/editions/edition-a/events/event-a/register', state: shared ? { explorerOrigin: 'shared', explorerSearch: 'discipline=music&q=Song' } : undefined }]}><Routes><Route path="/editions/:editionId/events/:eventId/register" element={<EventRegistrationPage editionReader={{ getById: async () => edition }} eventReader={{ getPublished: async () => event(type) }} membershipReader={{ getOwnMembership: async () => ownMembership }} registrationGateway={gateway} />} /><Route path="/participant/editions/:editionId/registrations/:registrationId" element={<p>Registration detail</p>} /></Routes></MemoryRouter></AuthContext.Provider>)
  return gateway
}

describe('EventRegistrationPage', () => {
  it('creates and displays an authoritative free individual confirmation', async () => {
    const user = userEvent.setup(); const gateway = renderPage('INDIVIDUAL')
    await user.click(await screen.findByRole('checkbox')); await user.click(screen.getByRole('button', { name: 'Confirm Registration' }))
    expect(await screen.findByText('You’re registered!')).toBeInTheDocument(); expect(screen.getByText('Your free event entry is confirmed.')).toBeInTheDocument(); expect(gateway.createIndividual).toHaveBeenCalledWith('edition-a', 'event-a', expect.any(String))
  })

  it('registers a coordinator-led group without requiring member details', async () => {
    const user = userEvent.setup(); const gateway = renderPage('GROUP')
    await user.click(await screen.findByRole('checkbox')); await user.click(screen.getByRole('button', { name: 'Confirm Group Registration' }))
    expect(await screen.findByText('Your free event entry is confirmed.')).toBeInTheDocument(); expect(gateway.createCoordinatorGroup).toHaveBeenCalledWith('edition-a', 'event-a', [], expect.any(String)); expect(gateway.createGroup).not.toHaveBeenCalled()
  })

  it('does not offer event registration without edition membership', async () => {
    renderPage('INDIVIDUAL', null)
    expect(await screen.findByText(/Join this edition before registering/)).toBeInTheDocument(); expect(screen.queryByRole('button', { name: 'Confirm Registration' })).not.toBeInTheDocument()
  })

  it('clears a completed result when the authenticated participant changes', async () => {
    const user = userEvent.setup(); const gateway = { createIndividual: vi.fn(async () => registration('INDIVIDUAL')), createGroup: vi.fn(async () => registration('GROUP')) }
    const editionReader = { getById: async () => edition }; const eventReader = { getPublished: async () => event('INDIVIDUAL') }
    const membershipReader = { getOwnMembership: async (_editionId: string, userId: string) => ({ ...membership, userId, tarangId: userId === 'user-a' ? 'TRG26-00001' : 'TRG26-00002' }) }
    const view = (uid: string) => <AuthContext.Provider value={{ session: { status: 'AUTHENTICATED', firebaseUser: { ...firebaseUser, uid } as User, globalUser: { ...globalUser, uid } }, logout: vi.fn(), completeProfile: vi.fn() }}><MemoryRouter initialEntries={['/editions/edition-a/events/event-a/register']}><Routes><Route path="/editions/:editionId/events/:eventId/register" element={<EventRegistrationPage editionReader={editionReader} eventReader={eventReader} membershipReader={membershipReader} registrationGateway={gateway} />} /></Routes></MemoryRouter></AuthContext.Provider>
    const { rerender } = render(view('user-a'))
    await user.click(await screen.findByRole('checkbox')); await user.click(screen.getByRole('button', { name: 'Confirm Registration' })); expect(await screen.findByText('You’re registered!')).toBeInTheDocument()
    rerender(view('user-b'))
    expect(await screen.findByText('TRG26-00002')).toBeInTheDocument(); expect(screen.queryByText('You’re registered!')).not.toBeInTheDocument()
  })
})

it('returns to the selected shared catalogue and filters after registration', async () => {
  const user = userEvent.setup()
  renderPage('INDIVIDUAL', membership, true)
  expect(await screen.findByRole('link', { name: 'Explore events' })).toHaveAttribute('href', '/events?discipline=music&q=Song&edition=edition-a')
  await user.click(screen.getByRole('checkbox'))
  await user.click(screen.getByRole('button', { name: 'Confirm Registration' }))
  expect(await screen.findByRole('link', { name: 'Explore More Events' })).toHaveAttribute('href', '/events?discipline=music&q=Song&edition=edition-a')
})
