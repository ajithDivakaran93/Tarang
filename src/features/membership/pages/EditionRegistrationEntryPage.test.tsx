import { Timestamp } from 'firebase/firestore'
import type { User } from 'firebase/auth'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '@/features/auth/context/AuthContext'
import type { GlobalUser } from '@/features/auth/types/globalUser'
import type { AuthSessionState } from '@/features/auth/types/session'
import { DEFAULT_EDITION_FEATURE_FLAGS, type Edition } from '@/features/editions/types/edition'
import type { EditionMembership } from '../types/membership'
import { EditionRegistrationEntryPage } from './EditionRegistrationEntryPage'

const firebaseUser = { uid: 'user-a', phoneNumber: '+919876543210' } as User
const globalUser: GlobalUser = {
  uid: 'user-a', mobileE164: '+919876543210', mobileVerified: true, fullName: 'Participant One',
  email: null, status: 'ACTIVE', profileCompleted: true, createdAt: Timestamp.now(), updatedAt: Timestamp.now(),
}

function edition(overrides: Partial<Edition> = {}): Edition {
  return {
    id: 'edition-a', name: 'Tarang Community Edition', code: 'tarang-community', seasonLabel: null,
    status: 'REGISTRATION_OPEN', startDate: null, endDate: null, registrationOpenAt: null,
    registrationCloseAt: null, isPublic: true, isFeatured: true,
    branding: { title: null, subtitle: null, logoUrl: null }, featureFlags: { ...DEFAULT_EDITION_FEATURE_FLAGS },
    createdAt: new Date(), updatedAt: new Date(), ...overrides,
  }
}

function authValue(session: AuthSessionState): AuthContextValue {
  return {
    session,
    logout: vi.fn(async () => undefined),
    completeProfile: vi.fn(async () => globalUser),
  }
}

function LocationProbe({ label }: { label: string }) {
  const location = useLocation()
  return <p>{label}: {location.search}</p>
}

function renderEntry({
  session,
  currentEdition = edition(),
  membership = null,
}: {
  session: AuthSessionState
  currentEdition?: Edition | null
  membership?: EditionMembership | null
}) {
  const membershipReader = { getOwnMembership: vi.fn(async () => membership) }
  render(
    <AuthContext.Provider value={authValue(session)}>
      <MemoryRouter initialEntries={['/editions/edition-a/register']}>
        <Routes>
          <Route path="/editions/:editionId/register" element={<EditionRegistrationEntryPage editionReader={{ getById: async () => currentEdition }} membershipReader={membershipReader} />} />
          <Route path="/auth" element={<LocationProbe label="Authentication destination" />} />
          <Route path="/profile" element={<LocationProbe label="Profile destination" />} />
          <Route path="/account-unavailable" element={<p>Account unavailable destination</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  return membershipReader
}

describe('EditionRegistrationEntryPage', () => {
  it('redirects an unauthenticated participant and preserves a validated return target', async () => {
    renderEntry({ session: { status: 'UNAUTHENTICATED' } })
    expect(await screen.findByText(`Authentication destination: ?returnTo=${encodeURIComponent('/editions/edition-a/register')}`)).toBeInTheDocument()
  })

  it('redirects an incomplete authenticated profile to completion', async () => {
    renderEntry({ session: { status: 'PROFILE_INCOMPLETE', firebaseUser, globalUser: { ...globalUser, profileCompleted: false } } })
    expect(await screen.findByText(`Profile destination: ?returnTo=${encodeURIComponent('/editions/edition-a/register')}`)).toBeInTheDocument()
  })

  it('preserves the unavailable-account boundary for suspended or deactivated users', async () => {
    renderEntry({
      session: {
        status: 'ACCOUNT_UNAVAILABLE',
        firebaseUser,
        globalUser: { ...globalUser, status: 'SUSPENDED' },
      },
    })
    expect(await screen.findByText('Account unavailable destination')).toBeInTheDocument()
  })

  it('shows an existing membership summary', async () => {
    renderEntry({
      session: { status: 'AUTHENTICATED', firebaseUser, globalUser },
      membership: {
        editionId: 'edition-a', userId: 'user-a', tarangId: 'TRG-00001', companyId: 'company-a',
        companyNameSnapshot: 'Acme Technologies', createdAt: new Date(), updatedAt: new Date(),
      },
    })
    expect(await screen.findByText('You are registered')).toBeInTheDocument()
    expect(screen.getByText('TRG-00001')).toBeInTheDocument()
    expect(screen.getByText('Acme Technologies')).toBeInTheDocument()
  })

  it('shows the Phase 1C.3B boundary without creating a membership', async () => {
    const reader = renderEntry({ session: { status: 'AUTHENTICATED', firebaseUser, globalUser } })
    expect(await screen.findByText('Company selection is coming next')).toBeInTheDocument()
    expect(reader.getOwnMembership).toHaveBeenCalledWith('edition-a', 'user-a')
  })

  it('does not require authentication or membership reads for closed registration', async () => {
    const reader = renderEntry({ session: { status: 'UNAUTHENTICATED' }, currentEdition: edition({ status: 'REGISTRATION_CLOSED' }) })
    expect(await screen.findByText('Registration cannot be started now')).toBeInTheDocument()
    expect(reader.getOwnMembership).not.toHaveBeenCalled()
  })

  it('does not expose registration entry for a public draft', async () => {
    const reader = renderEntry({ session: { status: 'UNAUTHENTICATED' }, currentEdition: edition({ status: 'DRAFT' }) })
    expect(await screen.findByText('Registration cannot be started now')).toBeInTheDocument()
    expect(screen.getByText('Registration is not open yet')).toBeInTheDocument()
    expect(reader.getOwnMembership).not.toHaveBeenCalled()
  })

  it('shows a non-sensitive unavailable state for invalid or hidden editions', async () => {
    renderEntry({ session: { status: 'UNAUTHENTICATED' }, currentEdition: null })
    expect(await screen.findByText('This public edition is unavailable or does not exist.')).toBeInTheDocument()
  })

  it('shows membership read errors without taking registration action', async () => {
    const membershipReader = { getOwnMembership: vi.fn(async () => { throw new Error('denied') }) }
    render(
      <AuthContext.Provider value={authValue({ status: 'AUTHENTICATED', firebaseUser, globalUser })}>
        <MemoryRouter initialEntries={['/editions/edition-a/register']}><Routes><Route path="/editions/:editionId/register" element={<EditionRegistrationEntryPage editionReader={{ getById: async () => edition() }} membershipReader={membershipReader} />} /></Routes></MemoryRouter>
      </AuthContext.Provider>,
    )
    expect(await screen.findByRole('alert')).toHaveTextContent('No registration action was taken')
  })
})
