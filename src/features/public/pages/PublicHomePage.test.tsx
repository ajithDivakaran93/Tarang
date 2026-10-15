import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { DEFAULT_EDITION_FEATURE_FLAGS, type Edition } from '@/features/editions/types/edition'
import { PublicHomePage } from './PublicHomePage'

function edition(overrides: Partial<Edition> = {}): Edition {
  return {
    id: 'season-four', name: 'Tarang Season Four', code: 'season-four', seasonLabel: 'Season 04',
    status: 'REGISTRATION_OPEN', startDate: new Date('2027-01-10'), endDate: new Date('2027-02-20'),
    registrationOpenAt: null, registrationCloseAt: null, isPublic: true, isFeatured: true,
    branding: { title: 'Tarang Season Four', subtitle: 'The next public edition.', logoUrl: null },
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
    expect(await screen.findByRole('heading', { name: 'Tarang Season Four' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View featured edition' })).toHaveAttribute('href', '/editions/season-four')
    expect(screen.getByRole('link', { name: 'Start registration' })).toHaveAttribute('href', '/editions/season-four/register')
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
