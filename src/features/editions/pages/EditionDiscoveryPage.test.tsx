import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { DEFAULT_EDITION_FEATURE_FLAGS, type Edition } from '../types/edition'
import { EditionDiscoveryPage } from './EditionDiscoveryPage'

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
})
