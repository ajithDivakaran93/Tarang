import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_EDITION_FEATURE_FLAGS, type Edition } from '../types/edition'
import { EditionDiscoveryPage } from './EditionDiscoveryPage'

// Public-page tests represent an anonymous visitor.
vi.mock('@/features/auth/hooks/useAuth', () => ({ useAuth: () => ({ session: { status: 'UNAUTHENTICATED' } }) }))

function edition(overrides: Partial<Edition> = {}): Edition {
  return {
    id: 'edition-open',
    name: 'Tarang Open Edition',
    code: 'tarang-open',
    seasonLabel: 'Season X',
    status: 'REGISTRATION_OPEN',
    startDate: new Date('2028-02-10T09:00:00Z'),
    endDate: new Date('2028-02-12T18:00:00Z'),
    registrationOpenAt: null,
    registrationCloseAt: null,
    isPublic: true,
    isFeatured: true,
    branding: { title: null, subtitle: 'A public arts festival edition.', logoUrl: null },
    featureFlags: { ...DEFAULT_EDITION_FEATURE_FLAGS },
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  }
}

function renderPage(service: Parameters<typeof EditionDiscoveryPage>[0]['service']) {
  return render(<MemoryRouter><EditionDiscoveryPage service={service} /></MemoryRouter>)
}

describe('EditionDiscoveryPage', () => {
  it('shows a loading state', () => {
    renderPage({ discover: () => new Promise(() => undefined) })
    expect(screen.getByText('Loading public editions…')).toBeInTheDocument()
  })

  it('shows an empty state', async () => {
    renderPage({ discover: async () => ({ editions: [], featuredEdition: null }) })
    expect(await screen.findByText('No public editions yet')).toBeInTheDocument()
  })

  it('shows an error state', async () => {
    renderPage({ discover: async () => { throw new Error('offline') } })
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be loaded')
  })

  it('highlights the featured edition and offers registration only when open', async () => {
    const open = edition()
    const closed = edition({ id: 'edition-closed', name: 'Tarang Closed Edition', status: 'REGISTRATION_CLOSED', isFeatured: false })
    renderPage({ discover: async () => ({ editions: [open, closed], featuredEdition: open }) })
    expect(await screen.findAllByText('Featured edition')).toHaveLength(2)
    expect(screen.getAllByRole('link', { name: 'Register' })).toHaveLength(1)
    expect(screen.getByText('Registration is closed')).toBeInTheDocument()
  })

  it('shows a public draft with date fallbacks but no registration action', async () => {
    const draft = edition({
      id: 'generated-season-four-id',
      code: 'tarang-2027',
      name: 'Tarang Season 4',
      seasonLabel: 'Season 4 | 2027',
      status: 'DRAFT',
      startDate: null,
      endDate: null,
      isFeatured: false,
      branding: { title: 'Tarang Season 4', subtitle: 'Infopark, Kochi · January–February 2027', logoUrl: null },
    })
    renderPage({ discover: async () => ({ editions: [draft], featuredEdition: null }) })

    expect(await screen.findByRole('heading', { name: 'Tarang Season 4' })).toBeInTheDocument()
    expect(screen.getByText('Dates to be announced')).toBeInTheDocument()
    expect(screen.getByText('Registration is not open yet')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Register' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View edition' })).toHaveAttribute('href', '/editions/generated-season-four-id')
  })
})
