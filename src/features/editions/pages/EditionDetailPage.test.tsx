import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { DEFAULT_EDITION_FEATURE_FLAGS, type Edition } from '../types/edition'
import { EditionDetailPage } from './EditionDetailPage'

function edition(overrides: Partial<Edition> = {}): Edition {
  return {
    id: 'edition-a', name: 'Tarang Community Edition', code: 'community', seasonLabel: 'Season X',
    status: 'REGISTRATION_OPEN', startDate: new Date('2028-02-10'), endDate: new Date('2028-02-12'),
    registrationOpenAt: null, registrationCloseAt: null, isPublic: true, isFeatured: true,
    branding: { title: 'Configured Edition Title', subtitle: 'Configured public edition subtitle.', logoUrl: null },
    featureFlags: { ...DEFAULT_EDITION_FEATURE_FLAGS }, createdAt: new Date(), updatedAt: new Date(), ...overrides,
  }
}

function renderPage(currentEdition: Edition | null) {
  render(
    <MemoryRouter initialEntries={['/editions/edition-a']}>
      <Routes><Route path="/editions/:editionId" element={<EditionDetailPage service={{ getById: async () => currentEdition }} />} /></Routes>
    </MemoryRouter>,
  )
}

describe('EditionDetailPage', () => {
  it('uses configured branding and offers registration only while open', async () => {
    renderPage(edition())
    expect(await screen.findByRole('heading', { name: 'Configured Edition Title' })).toBeInTheDocument()
    expect(screen.getByText('Configured public edition subtitle.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Start registration' })).toHaveAttribute('href', '/editions/edition-a/register')
  })

  it('keeps unavailable editions non-sensitive', async () => {
    renderPage(null)
    expect(await screen.findByText('This public edition is unavailable or does not exist.')).toBeInTheDocument()
  })

  it('does not render a registration action for closed lifecycle states', async () => {
    renderPage(edition({ status: 'COMPLETED' }))
    expect(await screen.findByText('This edition has concluded')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Start registration' })).not.toBeInTheDocument()
  })

  it('shows missing-date fallbacks and no registration action for a public draft', async () => {
    renderPage(edition({
      id: 'edition-a',
      code: 'tarang-2027',
      name: 'Tarang Season 4',
      seasonLabel: 'Season 4 | 2027',
      status: 'DRAFT',
      startDate: null,
      endDate: null,
      branding: { title: 'Tarang Season 4', subtitle: 'Infopark, Kochi · January–February 2027', logoUrl: null },
    }))

    expect(await screen.findByRole('heading', { name: 'Tarang Season 4' })).toBeInTheDocument()
    expect(screen.getAllByText('Dates to be announced')).toHaveLength(2)
    expect(screen.getByText('Registration dates to be announced')).toBeInTheDocument()
    expect(screen.getByText('Registration is not open yet')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Start registration' })).not.toBeInTheDocument()
  })
})
