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
})
