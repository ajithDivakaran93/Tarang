import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/features/auth/context/AuthContext'
import type { ReactNode } from 'react'
import { DEFAULT_EDITION_FEATURE_FLAGS, type Edition } from '@/features/editions/types/edition'
import type { EventRegistration } from '@/features/registrations/types/eventRegistration'
import type { FestivalEvent } from '../types/event'
import { PublicEventDirectoryPage } from './PublicEventDirectoryPage'
import type { AuthSessionState } from '@/features/auth/types/session'
import { membershipService } from '@/features/membership/services/membershipServiceInstance'
import { eventRegistrationService } from '@/features/registrations/services/eventRegistrationServiceInstance'
import { PublicEventDetailPage } from './PublicEventDetailPage'
import { listMyTestEditionIds } from '@/features/editions/services/testEditionDiscovery'
import { PublicEventListPage } from './PublicEventListPage'

vi.mock('@/features/editions/services/testEditionDiscovery', () => ({ listMyTestEditionIds: vi.fn() }))

const edition: Edition = { id: 'edition-a', name: 'Tarang Community Edition', code: 'community', seasonLabel: null, status: 'REGISTRATION_OPEN', startDate: null, endDate: null, registrationOpenAt: null, registrationCloseAt: null, isPublic: true, isFeatured: false, branding: { title: null, subtitle: null, logoUrl: null }, featureFlags: DEFAULT_EDITION_FEATURE_FLAGS, createdAt: new Date(), updatedAt: new Date() }
function festivalEvent(overrides: Partial<FestivalEvent> = {}): FestivalEvent {
  return { id: 'event-a', editionId: 'edition-a', name: 'Classical Group Dance', code: 'classical-group-dance', category: 'Dance', type: 'GROUP', mode: 'LIVE', description: 'A live cultural performance.', rules: 'Follow the published time limit.', eligibility: 'Open to edition participants.', minParticipants: 4, maxParticipants: 12, maxEntriesPerParticipant: 1, maxEntriesPerCompany: 2, capacity: 30, feeAmountPaise: 150000, currency: 'INR', registrationOpenAt: null, registrationCloseAt: null, startsAt: new Date('2027-02-01T04:30:00Z'), endsAt: new Date('2027-02-01T06:30:00Z'), venue: 'Main stage', judgingCriteria: ['Technique'], prizes: [{ position: 1, label: 'First', points: 10 }], status: 'PUBLISHED', publishedAt: new Date(), createdAt: new Date(), updatedAt: new Date(), ...overrides }
}

function publicSession(children: ReactNode, session: AuthSessionState = {status:'UNAUTHENTICATED'}) {
  return <AuthContext.Provider value={{ session, logout:vi.fn(), completeProfile:vi.fn() }}>{children}</AuthContext.Provider>
}

describe('public event pages', () => {
  it('renders published events and supports accessible category filtering', async () => {
    const user = userEvent.setup()
    render(publicSession(<MemoryRouter initialEntries={['/editions/edition-a/events']}><Routes><Route path="/editions/:editionId/events" element={<PublicEventListPage editionReader={{ getById: async () => edition }} eventReader={{ listPublished: async () => [festivalEvent(), festivalEvent({ id: 'event-b', name: 'Solo Music', code: 'solo-music', category: 'Music', type: 'INDIVIDUAL', minParticipants: 1, maxParticipants: 1 })] }} />} /></Routes></MemoryRouter>))
    expect(await screen.findByRole('heading', { name: 'Explore events' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View details: Classical Group Dance' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /register/i })).not.toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Category'), 'Dance')
    expect(screen.getByRole('heading', { name: 'Classical Group Dance' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Solo Music' })).not.toBeInTheDocument()
  })

  it('labels the anonymous test event catalogue and details as testing only', async () => {
    const testEdition = { ...edition, isPublic: false, isTest: true }
    const catalog = render(publicSession(<MemoryRouter initialEntries={['/editions/edition-a/events']}><Routes><Route path="/editions/:editionId/events" element={<PublicEventListPage editionReader={{ getById: async () => testEdition }} eventReader={{ listPublished: async () => [festivalEvent()] }} />} /></Routes></MemoryRouter>))
    expect(await screen.findByText(/Test edition only/)).toHaveTextContent('organizer-approved access')
    expect(screen.getByRole('heading', { name: 'Classical Group Dance' })).toBeInTheDocument()
    catalog.unmount()
    render(publicSession(<MemoryRouter initialEntries={['/editions/edition-a/events/event-a']}><Routes><Route path="/editions/:editionId/events/:eventId" element={<PublicEventDetailPage editionReader={{ getById: async () => testEdition }} eventReader={{ getPublished: async () => festivalEvent() }} />} /></Routes></MemoryRouter>))
    expect(await screen.findByText(/Test edition only/)).toHaveTextContent('organizer-approved access')
    expect(screen.getByRole('heading', { name: 'Classical Group Dance' })).toBeInTheDocument()
  })

  it('renders an honest empty catalog', async () => {
    render(publicSession(<MemoryRouter initialEntries={['/editions/edition-a/events']}><Routes><Route path="/editions/:editionId/events" element={<PublicEventListPage editionReader={{ getById: async () => edition }} eventReader={{ listPublished: async () => [] }} />} /></Routes></MemoryRouter>))
    expect(await screen.findByText('Events will be announced soon.')).toBeInTheDocument()
  })

  it('shows authoritative event detail without fabricating registration success', async () => {
    render(publicSession(<MemoryRouter initialEntries={['/editions/edition-a/events/event-a']}><Routes><Route path="/editions/:editionId/events/:eventId" element={<PublicEventDetailPage editionReader={{ getById: async () => edition }} eventReader={{ getPublished: async () => festivalEvent() }} />} /></Routes></MemoryRouter>))
    expect(await screen.findByRole('heading', { name: 'Classical Group Dance' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /register/i })).not.toBeInTheDocument()
    expect(screen.getByText('Event information')).toBeInTheDocument()
    expect(screen.queryByText(/successfully registered/i)).not.toBeInTheDocument()
  })
})


afterEach(() => { vi.restoreAllMocks(); vi.mocked(listMyTestEditionIds).mockReset() })
const testEdition = { ...edition, id: 'test-edition', isPublic: false, isTest: true, name: 'Test programme' }
const member = { editionId: edition.id, userId: 'member', tarangId: 'T-1', companyId: 'company', companyNameSnapshot: 'Company', createdAt: new Date(), updatedAt: new Date() }
const authenticated = { status: 'AUTHENTICATED', firebaseUser: { uid: 'member' }, globalUser: { uid: 'member' } } as AuthSessionState

describe('shared public directory', () => {
  it('defaults to an open public edition, switches to test programme, and returns from details with search intact', async () => {
    const user = userEvent.setup()
    const privateEdition = { ...edition, id: 'private', isPublic: false }
    const editionReader = { discover: vi.fn(async () => ({ featuredEdition: null, editions: [privateEdition, testEdition, edition] })), getById: async (id: string) => [edition, testEdition].find(item => item.id === id) ?? null }
    const eventReader = { listPublished: vi.fn(async (id: string) => [festivalEvent({ editionId: id }), festivalEvent({ id: 'draft', editionId: id, status: 'DRAFT', name: 'Hidden draft' }), festivalEvent({ id: 'foreign', editionId: 'other', name: 'Wrong edition' })]) }
    render(publicSession(<MemoryRouter initialEntries={['/events']}><Routes>
      <Route path="/events" element={<PublicEventDirectoryPage editionReader={editionReader} eventReader={eventReader} />} />
      <Route path="/events/:editionId/:eventId" element={<PublicEventDetailPage sharedExplorer editionReader={editionReader} eventReader={{ getPublished: async id => festivalEvent({ editionId: id }) }} />} />
    </Routes></MemoryRouter>))
    const selector = await screen.findByLabelText('Festival edition')
    expect(within(selector).getAllByRole('option')).toHaveLength(2)
    expect(selector).toHaveValue(edition.id)
    expect(await screen.findByRole('link', { name: 'View details: Classical Group Dance' })).toHaveAttribute('href', '/events/edition-a/event-a')
    await user.selectOptions(selector, testEdition.id)
    expect(await screen.findByText(/Test edition only/)).toBeInTheDocument()
    expect(screen.queryByText('Hidden draft')).not.toBeInTheDocument()
    expect(screen.queryByText('Wrong edition')).not.toBeInTheDocument()
    await user.type(screen.getByRole('searchbox'), 'Classical')
    await user.click(screen.getByRole('link', { name: 'View details: Classical Group Dance' }))
    expect(await screen.findByRole('heading', { name: 'Classical Group Dance' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /register/i })).not.toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Explore events' }))
    expect(await screen.findByRole('searchbox')).toHaveValue('Classical')
    expect(screen.getByLabelText('Festival edition')).toHaveValue(testEdition.id)
    expect(editionReader.discover).toHaveBeenCalledWith(true)
  })

  it('shows the registration-open test edition when no official programme is available', async () => {
    const reader = { discover: async () => ({ featuredEdition: null, editions: [testEdition] }), getById: async () => testEdition }
    render(publicSession(<MemoryRouter initialEntries={['/events']}><Routes><Route path="/events" element={<PublicEventDirectoryPage editionReader={reader} eventReader={{ listPublished: async () => [festivalEvent({ editionId: testEdition.id })] }} />} /></Routes></MemoryRouter>))
    expect(await screen.findByRole('link', { name: 'View details: Classical Group Dance' })).toHaveAttribute('href', '/events/test-edition/event-a')
    expect(screen.queryByRole('link', { name: /register/i })).not.toBeInTheDocument()
  })

  it('shows registration on the shared route for a joined public participant', async () => {
    const membership = vi.spyOn(membershipService, 'getOwnMembership').mockResolvedValue(member)
    vi.spyOn(eventRegistrationService, 'listMine').mockResolvedValue([])
    render(publicSession(<MemoryRouter initialEntries={['/events']}><Routes><Route path="/events" element={<PublicEventDirectoryPage editionReader={{ discover: async () => ({ featuredEdition: edition, editions: [edition] }), getById: async () => edition }} eventReader={{ listPublished: async () => [festivalEvent()] }} />} /></Routes></MemoryRouter>, authenticated))
    expect(await screen.findByRole('link', { name: 'Register Group' })).toHaveAttribute('href', '/editions/edition-a/events/event-a/register')
    expect(membership).toHaveBeenCalledWith(edition.id, 'member')
    expect(screen.getByRole('navigation', { name: 'Edition registration navigation' })).toBeInTheDocument()
  })

  function renderTestExplorer(session: AuthSessionState = authenticated) {
    const reader = { discover: async () => ({ featuredEdition: null, editions: [testEdition] }), getById: async () => testEdition }
    return render(publicSession(<MemoryRouter initialEntries={['/events?discipline=dance']}><Routes>
      <Route path="/events" element={<PublicEventDirectoryPage editionReader={reader} eventReader={{ listPublished: async () => [festivalEvent({ editionId: testEdition.id })] }} />} />
      <Route path="/events/:editionId/:eventId" element={<PublicEventDetailPage sharedExplorer editionReader={reader} eventReader={{ getPublished: async () => festivalEvent({ editionId: testEdition.id }) }} />} />
    </Routes></MemoryRouter>, session))
  }

  it('shows group and detail registration for a granted, joined test participant with filtered return', async () => {
    const user = userEvent.setup()
    vi.mocked(listMyTestEditionIds).mockResolvedValue([testEdition.id])
    vi.spyOn(membershipService, 'getOwnMembership').mockResolvedValue({ ...member, editionId: testEdition.id })
    vi.spyOn(eventRegistrationService, 'listMine').mockResolvedValue([])
    renderTestExplorer()
    expect(await screen.findByRole('link', { name: 'Register Group' })).toHaveAttribute('href', '/editions/test-edition/events/event-a/register')
    await user.click(screen.getByText('Event guidelines'))
    await user.click(screen.getByRole('link', { name: 'Full event details' }))
    expect(await screen.findByRole('link', { name: 'Register for this event' })).toHaveAttribute('href', '/editions/test-edition/events/event-a/register')
    await user.click(screen.getByRole('link', { name: 'Explore events' }))
    expect(await screen.findByText('Category: Dance')).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'Register Group' })).toBeInTheDocument()
  })

  it('registers a solo event directly from the shared catalogue only after confirmation', async () => {
    const user = userEvent.setup()
    const item = festivalEvent({ name: 'Solo Song', type: 'INDIVIDUAL', minParticipants: 1, maxParticipants: 1 })
    vi.spyOn(membershipService, 'getOwnMembership').mockResolvedValue(member)
    vi.spyOn(eventRegistrationService, 'listMine').mockResolvedValue([])
    const create = vi.spyOn(eventRegistrationService, 'createIndividual').mockResolvedValue({
      id: 'entry-a', editionId: edition.id, eventId: item.id, eventCodeSnapshot: item.code, eventNameSnapshot: item.name,
      type: 'INDIVIDUAL', status: 'CONFIRMED', amountPaise: 0, currency: 'INR', expiresAt: null,
      participantIds: ['member'], participantTarangIds: ['T-1'], confirmedParticipantIds: ['member'], pendingParticipantIds: [],
      initiatorUserId: 'member', companyId: member.companyId, companyNameSnapshot: member.companyNameSnapshot,
      origin: 'PARTICIPANT', paymentStatus: 'NOT_REQUIRED', paymentResponsibility: { type: 'PARTICIPANT', userId: 'member', companyId: null, batchId: null },
      paymentOrderId: null, idempotencyKey: 'request-1234567890', cancelledAt: null, cancelledByUid: null, createdAt: new Date(), updatedAt: new Date(),
    } satisfies EventRegistration)
    render(publicSession(<MemoryRouter initialEntries={['/events']}><Routes><Route path="/events" element={<PublicEventDirectoryPage editionReader={{ discover: async () => ({ featuredEdition: edition, editions: [edition] }), getById: async () => edition }} eventReader={{ listPublished: async () => [item] }} />} /></Routes></MemoryRouter>, authenticated))
    await user.click(await screen.findByRole('button', { name: 'Register' }))
    expect(create).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Confirm Registration' }))
    expect(await screen.findByRole('link', { name: 'View entry' })).toHaveAttribute('href', '/participant/editions/edition-a/registrations/entry-a')
    expect(create).toHaveBeenCalledWith(edition.id, item.id, expect.any(String))
    expect(screen.getByRole('progressbar', { name: 'Solo registrations used' })).toHaveAttribute('aria-valuenow', '1')
  })

  it('rechecks the tester grant on detail navigation and hides registration after revocation', async () => {
    const user = userEvent.setup()
    vi.mocked(listMyTestEditionIds).mockResolvedValueOnce([testEdition.id]).mockResolvedValue([])
    vi.spyOn(membershipService, 'getOwnMembership').mockResolvedValue({ ...member, editionId: testEdition.id })
    vi.spyOn(eventRegistrationService, 'listMine').mockResolvedValue([])
    renderTestExplorer()
    await screen.findByRole('link', { name: 'Register Group' })
    await user.click(screen.getByText('Event guidelines'))
    await user.click(screen.getByRole('link', { name: 'Full event details' }))
    expect(await screen.findByRole('heading', { name: 'Classical Group Dance' })).toBeInTheDocument()
    await waitFor(() => expect(listMyTestEditionIds).toHaveBeenCalledTimes(2))
    expect(screen.queryByRole('link', { name: 'Register for this event' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Join edition' })).not.toBeInTheDocument()
  })

  it('offers joining only after a tester grant for someone without edition membership', async () => {
    vi.mocked(listMyTestEditionIds).mockResolvedValue([testEdition.id])
    vi.spyOn(membershipService, 'getOwnMembership').mockResolvedValue(null)
    const entries = vi.spyOn(eventRegistrationService, 'listMine')
    renderTestExplorer()
    expect(await screen.findByRole('link', { name: 'Join edition' })).toHaveAttribute('href', '/editions/test-edition/register')
    expect(screen.queryByRole('link', { name: 'Register Group' })).not.toBeInTheDocument()
    expect(entries).not.toHaveBeenCalled()
  })

  it.each(['missing', 'failed'])('keeps the test explorer view-only when grant verification is %s', async status => {
    if (status === 'missing') vi.mocked(listMyTestEditionIds).mockResolvedValue([])
    else vi.mocked(listMyTestEditionIds).mockRejectedValue(new Error('unavailable'))
    const membership = vi.spyOn(membershipService, 'getOwnMembership').mockResolvedValue({ ...member, editionId: testEdition.id })
    const entries = vi.spyOn(eventRegistrationService, 'listMine')
    const user = userEvent.setup()
    renderTestExplorer()
    await screen.findByRole('link', { name: 'View details: Classical Group Dance' })
    await waitFor(() => expect(listMyTestEditionIds).toHaveBeenCalled())
    expect(screen.queryByRole('link', { name: 'Register Group' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Join edition' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'View details: Classical Group Dance' }))
    await screen.findByRole('heading', { name: 'Classical Group Dance' })
    expect(screen.queryByRole('link', { name: 'Register for this event' })).not.toBeInTheDocument()
    expect(membership).not.toHaveBeenCalled()
    expect(entries).not.toHaveBeenCalled()
  })

  it('does not read grants or membership for an anonymous test visitor', async () => {
    vi.mocked(listMyTestEditionIds).mockClear()
    const membership = vi.spyOn(membershipService, 'getOwnMembership')
    renderTestExplorer({ status: 'UNAUTHENTICATED' })
    await screen.findByRole('link', { name: 'View details: Classical Group Dance' })
    expect(listMyTestEditionIds).not.toHaveBeenCalled()
    expect(membership).not.toHaveBeenCalled()
  })

  it('does not offer event registration after registration closes', async () => {
    const closed = { ...edition, status: 'REGISTRATION_CLOSED' } as Edition
    vi.spyOn(membershipService, 'getOwnMembership').mockResolvedValue(member)
    vi.spyOn(eventRegistrationService, 'listMine').mockResolvedValue([])
    render(publicSession(<MemoryRouter initialEntries={['/events']}><Routes><Route path="/events" element={<PublicEventDirectoryPage editionReader={{ discover: async () => ({ featuredEdition: closed, editions: [closed] }), getById: async () => closed }} eventReader={{ listPublished: async () => [festivalEvent()] }} />} /></Routes></MemoryRouter>, authenticated))
    expect(await screen.findByText('Edition registration is not open')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Register Group' })).not.toBeInTheDocument()
  })

  it('retains registration actions on the existing edition explorer for a joined participant', async () => {
    vi.spyOn(membershipService, 'getOwnMembership').mockResolvedValue(member)
    vi.spyOn(eventRegistrationService, 'listMine').mockResolvedValue([])
    render(publicSession(<MemoryRouter initialEntries={['/editions/edition-a/events']}><Routes><Route path="/editions/:editionId/events" element={<PublicEventListPage editionReader={{ getById: async () => edition }} eventReader={{ listPublished: async () => [festivalEvent()] }} />} /></Routes></MemoryRouter>, authenticated))
    expect(await screen.findByRole('link', { name: 'Register Group' })).toHaveAttribute('href', '/editions/edition-a/events/event-a/register')
  })

  it('does not expose a registration action when the membership read fails', async () => {
    const membershipReader = { getOwnMembership: vi.fn().mockRejectedValue(new Error('permission-denied')) }
    render(publicSession(<MemoryRouter initialEntries={['/editions/edition-a/events/event-a']}><Routes><Route path="/editions/:editionId/events/:eventId" element={<PublicEventDetailPage editionReader={{ getById: async () => edition }} eventReader={{ getPublished: async () => festivalEvent() }} membershipReader={membershipReader} />} /></Routes></MemoryRouter>, authenticated))
    expect(await screen.findByRole('heading', { name: 'Classical Group Dance' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /register/i })).not.toBeInTheDocument()
  })

  it('retains detail registration only for an authorized joined participant', async () => {
    const membershipReader = { getOwnMembership: vi.fn(async () => member) }
    render(publicSession(<MemoryRouter initialEntries={['/editions/edition-a/events/event-a']}><Routes><Route path="/editions/:editionId/events/:eventId" element={<PublicEventDetailPage editionReader={{ getById: async () => edition }} eventReader={{ getPublished: async () => festivalEvent() }} membershipReader={membershipReader} />} /></Routes></MemoryRouter>, authenticated))
    expect(await screen.findByRole('link', { name: 'Register for this event' })).toHaveAttribute('href', '/editions/edition-a/events/event-a/register')
  })
})


it('opens the chosen homepage discipline, preserves it through details and clears it to browse all events', async () => {
  const user = userEvent.setup()
  const items = [festivalEvent(), festivalEvent({ id: 'music', name: 'Solo Music', category: 'Music - Solo' }), festivalEvent({ id: 'art', name: 'Pencil Drawing', category: 'Fine Arts - Solo' })]
  const reader = { discover: async () => ({ featuredEdition: edition, editions: [edition] }), getById: async () => edition }
  render(publicSession(<MemoryRouter initialEntries={['/events?discipline=art']}><Routes>
    <Route path="/events" element={<PublicEventDirectoryPage editionReader={reader} eventReader={{ listPublished: async () => items }} />} />
    <Route path="/events/:editionId/:eventId" element={<PublicEventDetailPage sharedExplorer editionReader={reader} eventReader={{ getPublished: async (_edition, id) => items.find(item => item.id === id) ?? null }} />} />
  </Routes></MemoryRouter>))
  expect(await screen.findByRole('link', { name: 'View details: Pencil Drawing' })).toBeInTheDocument()
  expect(screen.getByText('Category: Fine Arts')).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'View details: Solo Music' })).not.toBeInTheDocument()
  await user.click(screen.getByRole('link', { name: 'View details: Pencil Drawing' }))
  expect(await screen.findByRole('heading', { name: 'Pencil Drawing' })).toBeInTheDocument()
  await user.click(screen.getByRole('link', { name: 'Explore events' }))
  expect(await screen.findByText('Category: Fine Arts')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Show all categories' }))
  expect(screen.getByRole('link', { name: 'View details: Solo Music' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'View details: Classical Group Dance' })).toBeInTheDocument()
  expect(screen.queryByText('Category: Fine Arts')).not.toBeInTheDocument()
})
