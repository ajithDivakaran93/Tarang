import { render, screen } from '@testing-library/react'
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
      <PublicHomePage service={{ discover: async () => ({ featuredEdition, editions: featuredEdition ? [featuredEdition] : [] }) }} />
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
        <PublicHomePage service={{ discover: async () => ({ featuredEdition, editions: [featuredEdition, earlierEdition] }) }} />
      </MemoryRouter>,
    )
    expect(await screen.findByRole('heading', { name: 'Tarang Season Three' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View edition' })).toHaveAttribute('href', '/editions/season-three')
  })
})

it('links directly to the shared event explorer without rendering an event grid', async () => {
  renderPage(null)
  expect(screen.getByRole('link', { name: 'Explore events' })).toHaveAttribute('href', '/events')
  expect(screen.getByRole('link', { name: 'Explore all events' })).toHaveAttribute('href', '/events')
  expect(screen.getByRole('link', { name: 'Explore Dance events' })).toHaveAttribute('href', '/events?discipline=dance')
  expect(screen.getByRole('link', { name: 'Explore Music events' })).toHaveAttribute('href', '/events?discipline=music')
  expect(screen.getByRole('link', { name: 'Explore Fine Arts events' })).toHaveAttribute('href', '/events?discipline=art')
  expect(await screen.findByText('No public edition is featured yet.')).toBeInTheDocument()
  expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  expect(screen.queryByRole('list', { name: 'Published festival events' })).not.toBeInTheDocument()
})
