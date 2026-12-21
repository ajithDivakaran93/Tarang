import { act, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_EDITION_FEATURE_FLAGS, type Edition } from '@/features/editions/types/edition'
import { PublicHomePage } from './PublicHomePage'

const { useAuth, discoverDashboardEditions } = vi.hoisted(() => ({
  useAuth: vi.fn(),
  discoverDashboardEditions: vi.fn(),
}))
vi.mock('@/features/auth/hooks/useAuth', () => ({ useAuth }))
vi.mock('@/features/participant/services/dashboardEditionDiscovery', () => ({ discoverDashboardEditions }))
beforeEach(() => {
  useAuth.mockReturnValue({ session: { status: 'UNAUTHENTICATED' } })
  discoverDashboardEditions.mockReset()
})

function edition(overrides: Partial<Edition> = {}): Edition {
  return {
    id: 'generated-season-four-id', name: 'Tarang Season 4', code: 'tarang-2027', seasonLabel: 'Season 4 | 2027',
    status: 'REGISTRATION_OPEN', startDate: null, endDate: null,
    registrationOpenAt: null, registrationCloseAt: null, isPublic: true, isFeatured: true,
    branding: { title: 'Tarang Season 4', subtitle: 'Infopark, Kochi · January–February 2027', logoUrl: null },
    featureFlags: { ...DEFAULT_EDITION_FEATURE_FLAGS }, createdAt: new Date(), updatedAt: new Date(), ...overrides,
  }
}

async function renderPage(featuredEdition: Edition | null) {
  await act(async () => { render(
    <MemoryRouter>
      <PublicHomePage service={{ discover: async () => ({ featuredEdition, editions: featuredEdition ? [featuredEdition] : [] }) }} />
    </MemoryRouter>,
  ) })
}

describe('PublicHomePage', () => {
  it('shows a featured-edition and registration CTA only when registration is open', async () => {
    await renderPage(edition())
    expect(await screen.findByRole('heading', { name: 'Tarang Season 4' })).toBeInTheDocument()
    expect(screen.getByText('Dates to be announced · Registration is open')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View featured edition' })).toHaveAttribute('href', '/editions/generated-season-four-id')
    expect(screen.getByRole('link', { name: 'Start registration' })).toHaveAttribute('href', '/editions/generated-season-four-id/register')
  })

  it('does not offer registration for a featured edition outside REGISTRATION_OPEN', async () => {
    await renderPage(edition({ status: 'REGISTRATION_CLOSED' }))
    expect(await screen.findByText(/Registration is closed/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Start registration' })).not.toBeInTheDocument()
  })

  it('retains public discovery when no edition is featured', async () => {
    await renderPage(null)
    expect(screen.queryByText('No public edition is featured yet.')).not.toBeInTheDocument()
    expect(screen.queryByText('The public edition archive is growing.')).not.toBeInTheDocument()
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
  await renderPage(null)
  expect(screen.getByRole('link', { name: 'Explore events' })).toHaveAttribute('href', '/events')
  expect(screen.getByRole('link', { name: 'Explore all events' })).toHaveAttribute('href', '/events')
  expect(screen.getByRole('link', { name: 'Explore Dance events' })).toHaveAttribute('href', '/events?discipline=dance')
  expect(screen.getByRole('link', { name: 'Explore Music events' })).toHaveAttribute('href', '/events?discipline=music')
  expect(screen.getByRole('link', { name: 'Explore Fine Arts events' })).toHaveAttribute('href', '/events?discipline=art')
  expect(screen.queryByText('No public edition is featured yet.')).not.toBeInTheDocument()
  expect(screen.queryByText('The public edition archive is growing.')).not.toBeInTheDocument()
  expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  expect(screen.queryByRole('list', { name: 'Published festival events' })).not.toBeInTheDocument()
})

it('retains the hero photo and keeps unauthorized guest homepage navigation read-only', async () => {
  await renderPage(null)
  expect(screen.getByRole('img', { name: /Classical dancer/ })).toHaveAttribute('src', '/media/tarang-hero.webp')
  expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/auth')
  expect(screen.queryByRole('region', { name: 'Authorized test editions' })).not.toBeInTheDocument()
  expect(discoverDashboardEditions).not.toHaveBeenCalled()
})

it('shows only authorized private test editions for signed-in participants', async () => {
  useAuth.mockReturnValue({ session: { status: 'AUTHENTICATED', firebaseUser: { uid: 'tester' } } })
  discoverDashboardEditions.mockResolvedValue({ editions: [
    edition({ id: 'test-edition', name: 'Testing festival', isTest: true, isPublic: false }),
    edition({ id: 'normal', name: 'Normal edition', isTest: false, isPublic: true }),
  ] })
  await renderPage(null)
  expect(await screen.findByRole('heading', { name: 'Testing festival' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'My dashboard', exact: true })).toHaveAttribute('href', '/participant')
  expect(screen.getByRole('link', { name: 'My Dashboard', exact: true })).toHaveAttribute('href', '/participant?edition=test-edition')
  expect(screen.getByRole('link', { name: 'Explore Events', exact: true })).toHaveAttribute('href', '/editions/test-edition/events')
  expect(screen.queryByRole('heading', { name: 'Normal edition' })).not.toBeInTheDocument()
})

it('does not feature a test edition even if discovery returns it', async () => {
  await renderPage(edition({ isTest: true, isPublic: false }))
  expect(screen.queryByRole('link', { name: 'Start registration' })).not.toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'View featured edition' })).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Explore events' })).toHaveAttribute('href', '/events')
})

it('keeps browsing available when public edition discovery fails', async () => {
  render(<MemoryRouter><PublicHomePage service={{ discover: async () => { throw new Error('offline') } }} /></MemoryRouter>)
  expect(await screen.findByRole('status')).toHaveTextContent('Edition details are temporarily unavailable.')
  expect(screen.getByRole('link', { name: 'Explore events' })).toHaveAttribute('href', '/events')
})
