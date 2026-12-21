import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/features/auth/context/AuthContext'
import type { ReactNode } from 'react'
import { DEFAULT_EDITION_FEATURE_FLAGS, type Edition } from '@/features/editions/types/edition'
import type { FestivalEvent } from '../types/event'
import { PublicEventDetailPage } from './PublicEventDetailPage'
import { PublicEventListPage } from './PublicEventListPage'

const edition: Edition = { id: 'edition-a', name: 'Tarang Community Edition', code: 'community', seasonLabel: null, status: 'REGISTRATION_OPEN', startDate: null, endDate: null, registrationOpenAt: null, registrationCloseAt: null, isPublic: true, isFeatured: false, branding: { title: null, subtitle: null, logoUrl: null }, featureFlags: DEFAULT_EDITION_FEATURE_FLAGS, createdAt: new Date(), updatedAt: new Date() }
function festivalEvent(overrides: Partial<FestivalEvent> = {}): FestivalEvent {
  return { id: 'event-a', editionId: 'edition-a', name: 'Classical Group Dance', code: 'classical-group-dance', category: 'Dance', type: 'GROUP', mode: 'LIVE', description: 'A live cultural performance.', rules: 'Follow the published time limit.', eligibility: 'Open to edition participants.', minParticipants: 4, maxParticipants: 12, maxEntriesPerParticipant: 1, maxEntriesPerCompany: 2, capacity: 30, feeAmountPaise: 150000, currency: 'INR', registrationOpenAt: null, registrationCloseAt: null, startsAt: new Date('2027-02-01T04:30:00Z'), endsAt: new Date('2027-02-01T06:30:00Z'), venue: 'Main stage', judgingCriteria: ['Technique'], prizes: [{ position: 1, label: 'First', points: 10 }], status: 'PUBLISHED', publishedAt: new Date(), createdAt: new Date(), updatedAt: new Date(), ...overrides }
}

function publicSession(children: ReactNode) {
  return <AuthContext.Provider value={{ session: {status:'UNAUTHENTICATED'}, logout:vi.fn(), completeProfile:vi.fn() }}>{children}</AuthContext.Provider>
}

describe('public event pages', () => {
  it('renders published events and supports accessible category filtering', async () => {
    const user = userEvent.setup()
    render(publicSession(<MemoryRouter initialEntries={['/editions/edition-a/events']}><Routes><Route path="/editions/:editionId/events" element={<PublicEventListPage editionReader={{ getById: async () => edition }} eventReader={{ listPublished: async () => [festivalEvent(), festivalEvent({ id: 'event-b', name: 'Solo Music', code: 'solo-music', category: 'Music', type: 'INDIVIDUAL', minParticipants: 1, maxParticipants: 1 })] }} />} /></Routes></MemoryRouter>))
    expect(await screen.findByRole('heading', { name: 'Explore events' })).toBeInTheDocument()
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
    expect(screen.getByRole('link', { name: 'Register for this event' })).toHaveAttribute('href', '/editions/edition-a/events/event-a/register')
    expect(screen.queryByText(/successfully registered/i)).not.toBeInTheDocument()
  })
})
