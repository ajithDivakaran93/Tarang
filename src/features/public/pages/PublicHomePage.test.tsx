import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { FestivalEvent } from '@/features/events/types/event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_EDITION_FEATURE_FLAGS, type Edition } from '@/features/editions/types/edition'
import { PublicHomePage } from './PublicHomePage'

// Public-page tests represent an anonymous visitor.
vi.mock('@/features/auth/hooks/useAuth', () => ({ useAuth: () => ({ session: { status: 'UNAUTHENTICATED' } }) }))

function edition(overrides: Partial<Edition> = {}): Edition {
  return {
    id: 'generated-season-four-id', name: 'Tarang Season 4', code: 'tarang-2027', seasonLabel: 'Season 4 | 2027',
    status: 'REGISTRATION_OPEN', startDate: null, endDate: null,
    registrationOpenAt: null, registrationCloseAt: null, isPublic: true, isFeatured: true,
    branding: { title: 'Tarang Season 4', subtitle: 'Infopark, Kochi · January–February 2027', logoUrl: null },
    featureFlags: { ...DEFAULT_EDITION_FEATURE_FLAGS }, createdAt: new Date(), updatedAt: new Date(), ...overrides,
  }
}

function renderPage(featuredEdition: Edition | null) {
  return render(
    <MemoryRouter>
      <PublicHomePage service={{ discover: async () => ({ featuredEdition, editions: featuredEdition ? [featuredEdition] : [] }) }} eventReader={{ listPublished: async () => [] }} />
    </MemoryRouter>,
  )
}

describe('PublicHomePage', () => {
  it('shows a featured-edition and registration CTA only when registration is open', async () => {
    renderPage(edition())
    expect(await screen.findByRole('heading', { name: 'Tarang Season 4' })).toBeInTheDocument()
    expect(screen.getByText('Dates to be announced · Registration is open')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View featured edition' })).toHaveAttribute('href', '/editions/generated-season-four-id')
    expect(screen.getByRole('link', { name: 'Start registration' })).toHaveAttribute('href', '/editions/generated-season-four-id/register')
  })

  it('does not offer registration for a featured edition outside REGISTRATION_OPEN', async () => {
    renderPage(edition({ status: 'REGISTRATION_CLOSED' }))
    expect(await screen.findByText(/Registration is closed/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Start registration' })).not.toBeInTheDocument()
  })

  it('retains public discovery when no edition is featured', async () => {
    renderPage(null)
    expect(await screen.findByText('No public edition is featured yet.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Explore public editions' })).toHaveAttribute('href', '/editions')
  })

  it('links to configured non-featured public editions without inventing archive content', async () => {
    const featuredEdition = edition()
    const earlierEdition = edition({
      id: 'season-three',
      name: 'Tarang Season Three',
      isFeatured: false,
      status: 'COMPLETED',
      branding: { title: 'Tarang Season Three', subtitle: null, logoUrl: null },
    })
    render(
      <MemoryRouter>
        <PublicHomePage service={{ discover: async () => ({ featuredEdition, editions: [featuredEdition, earlierEdition] }) }} eventReader={{ listPublished: async () => [] }} />
      </MemoryRouter>,
    )
    expect(await screen.findByRole('heading', { name: 'Tarang Season Three' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View edition' })).toHaveAttribute('href', '/editions/season-three')
  })
})

function event(overrides: Partial<FestivalEvent> = {}): FestivalEvent {
  return {
    id: 'solo-song', editionId: 'generated-season-four-id', name: 'Solo Song', code: 'solo-song', category: 'Music - Solo',
    type: 'INDIVIDUAL', mode: 'LIVE', description: 'Perform a song', rules: '', eligibility: '', minParticipants: 1, maxParticipants: 1,
    maxEntriesPerParticipant: 1, maxEntriesPerCompany: null, capacity: null, feeAmountPaise: 100, registrationOpenAt: null,
    registrationCloseAt: null, startsAt: null, endsAt: null, venue: '', judgingCriteria: [], prizes: [], status: 'PUBLISHED',
    currency: 'INR', publishedAt: new Date(), createdAt: new Date(), updatedAt: new Date(), ...overrides,
  }
}

function renderProgramme(editions: Edition[], featuredEdition: Edition | null, listPublished: (id: string) => Promise<FestivalEvent[]>) {
  return render(<MemoryRouter><PublicHomePage service={{ discover: async () => ({ editions, featuredEdition }) }} eventReader={{ listPublished }} /></MemoryRouter>)
}

describe('public homepage event programme', () => {
  it('shows real published event links and filters for anonymous visitors', async () => {
    const user = userEvent.setup()
    const current = edition()
    const reader = vi.fn(async () => [
      event(), event({ id: 'group-dance', name: 'Group Dance', category: 'Dance - Group', type: 'GROUP', minParticipants: 3, maxParticipants: 5, feeAmountPaise: 200 }),
      event({ id: 'draft', name: 'Hidden draft', status: 'DRAFT' }),
      event({ id: 'wrong', name: 'Wrong edition event', editionId: 'other' }),
    ])
    renderProgramme([current], current, reader)
    expect(await screen.findByRole('link', { name: 'View event: Solo Song' })).toHaveAttribute('href', '/editions/generated-season-four-id/events/solo-song')
    expect(reader).toHaveBeenCalledWith(current.id)
    expect(screen.getByRole('link', { name: 'Explore events' })).toHaveAttribute('href', '#festival-events')
    expect(screen.queryByText('Hidden draft')).not.toBeInTheDocument()
    expect(screen.queryByText('Wrong edition event')).not.toBeInTheDocument()
    const group = screen.getByRole('link', { name: 'View event: Group Dance' })
    expect(within(group).getByText('₹2')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Event category'), 'Music')
    expect(screen.queryByRole('link', { name: 'View event: Group Dance' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    await user.click(screen.getByRole('button', { name: 'Group', exact: true }))
    expect(screen.queryByRole('link', { name: 'View event: Solo Song' })).not.toBeInTheDocument()
    await user.type(screen.getByRole('searchbox'), 'not found')
    expect(screen.getByText('No events match these filters.')).toBeInTheDocument()
  })

  it('defaults to an open public edition and permits switching to an open test programme', async () => {
    const current = edition({ isFeatured: false })
    const past = edition({ id: 'past', name: 'Past edition', status: 'COMPLETED', isFeatured: false, branding: { title: 'Past edition', subtitle: null, logoUrl: null } })
    const privateEdition = edition({ id: 'private', isPublic: false, isFeatured: false })
    const testEdition = edition({ id: 'test', isPublic: false, isTest: true, isFeatured: false })
    const reader = vi.fn(async (id: string) => [event({ editionId: id, name: id === 'past' ? 'Past Song' : 'Solo Song' })])
    renderProgramme([past, privateEdition, testEdition, current], null, reader)
    expect(await screen.findByRole('link', { name: 'View event: Solo Song' })).toBeInTheDocument()
    expect(reader).toHaveBeenCalledWith(current.id)
    const selector = screen.getByLabelText('Festival edition')
    expect(within(selector).getAllByRole('option')).toHaveLength(3)
    await userEvent.setup().selectOptions(selector, 'past')
    expect(await screen.findByRole('link', { name: 'View event: Past Song' })).toHaveAttribute('href', '/editions/past/events/solo-song')
    expect(screen.queryByRole('link', { name: 'View event: Solo Song' })).not.toBeInTheDocument()
    await userEvent.setup().selectOptions(selector, 'test')
    expect(await screen.findByRole('link', { name: 'View event: Solo Song' })).toHaveAttribute('href', '/editions/test/events/solo-song')
    expect(screen.getByRole('note')).toHaveTextContent('Test edition.')
    expect(reader.mock.calls.map(([id]) => id)).toEqual([current.id, 'past', 'test'])
  })

  it('shows the test programme by default to anonymous visitors when no public edition exists', async () => {
    const test = edition({ id: 'test', isPublic: false, isTest: true, isFeatured: false })
    renderProgramme([test], null, async () => [event({ editionId: 'test' }), event({ editionId: 'test', id: 'draft', name: 'Hidden draft', status: 'DRAFT' })])
    expect(await screen.findByRole('link', { name: 'View event: Solo Song' })).toHaveAttribute('href', '/editions/test/events/solo-song')
    expect(screen.getByRole('note')).toHaveTextContent('organizer-approved access')
    expect(screen.getByRole('link', { name: 'Explore events' })).toHaveAttribute('href', '#festival-events')
    expect(screen.queryByText('Hidden draft')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Start registration' })).not.toBeInTheDocument()
  })

  it('makes large programmes browsable without a long initial list', async () => {
    const current = edition()
    renderProgramme([current], current, async () => Array.from({ length: 13 }, (_, i) => event({ id: 'event-' + i, name: 'Event ' + String(i + 1).padStart(2, '0') })))
    const list = await screen.findByRole('list', { name: 'Published festival events' })
    expect(within(list).getAllByRole('link')).toHaveLength(12)
    await userEvent.setup().click(screen.getByRole('button', { name: /Show more events/ }))
    expect(within(list).getAllByRole('link')).toHaveLength(13)
  })

  it('recovers from a failed programme read', async () => {
    const current = edition()
    const reader = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([event()])
    renderProgramme([current], current, reader)
    expect(await screen.findByRole('alert')).toHaveTextContent('Events could not be loaded')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('link', { name: 'View event: Solo Song' })).toBeInTheDocument()
  })

  it('does not fetch any events when no browsable edition exists', async () => {
    const reader = vi.fn(async () => [])
    renderProgramme([edition({ isPublic: false, isTest: true, isFeatured: false, status: 'DRAFT' })], null, reader)
    expect(await screen.findByText('Events will appear here when a public festival edition is announced.')).toBeInTheDocument()
    expect(reader).not.toHaveBeenCalled()
  })
})
