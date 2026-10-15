import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/features/auth/context/AuthContext'
import { SiteHeader } from './SiteHeader'

describe('SiteHeader', () => {
  it('provides an accessible mobile navigation disclosure', () => {
    render(
      <AuthContext.Provider value={{ session: { status: 'UNAUTHENTICATED' }, logout: vi.fn(async () => undefined), completeProfile: vi.fn(async () => { throw new Error('not used') }) }}>
        <MemoryRouter><SiteHeader /></MemoryRouter>
      </AuthContext.Provider>,
    )
    const toggle = screen.getByRole('button', { name: 'Open navigation menu' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(toggle)
    expect(screen.getByRole('button', { name: 'Close navigation menu' })).toHaveAttribute('aria-expanded', 'true')
    const mobileNavigation = screen.getByRole('navigation', { name: 'Mobile navigation' })
    expect(mobileNavigation).toHaveTextContent('Editions')
    expect(mobileNavigation).toHaveTextContent('Sign in')
  })
})
