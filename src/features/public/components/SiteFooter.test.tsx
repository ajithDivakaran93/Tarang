import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { SiteFooter } from './SiteFooter'

const { useAuth } = vi.hoisted(() => ({ useAuth: vi.fn() }))
vi.mock('@/features/auth/hooks/useAuth', () => ({ useAuth }))

describe('SiteFooter', () => {
  it.each([
    ['UNAUTHENTICATED', 'Sign in', '/auth'],
    ['AUTHENTICATED', 'My dashboard', '/participant'],
  ])('offers appropriate navigation for %s visitors', (status, label, href) => {
    useAuth.mockReturnValue({ session: { status } })
    render(<MemoryRouter><SiteFooter /></MemoryRouter>)
    expect(screen.getByRole('link', { name: label })).toHaveAttribute('href', href)
    expect(screen.getByRole('link', { name: 'Explore events' })).toHaveAttribute('href', '/events')
    expect(screen.getByRole('link', { name: 'Editions' })).toHaveAttribute('href', '/editions')
    expect(screen.queryByRole('heading', { name: 'Partnerships' })).not.toBeInTheDocument()
  })
})
