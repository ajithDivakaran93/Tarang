import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { AdminEditionNav } from './AdminEditionNav'

vi.mock('@/features/editions/services/editionServiceInstance', () => ({
  editionService: { getById: vi.fn().mockResolvedValue(null) },
}))

describe('AdminEditionNav', () => {
  it('shows the edition sections on nested event routes with one active tab', () => {
    render(<MemoryRouter initialEntries={['/admin/editions/season-4/events/event-1']}><AdminEditionNav /></MemoryRouter>)
    const nav = screen.getByRole('navigation', { name: 'Edition administration' })
    expect(within(nav).getAllByRole('link')).toHaveLength(5)
    expect(within(nav).getByRole('link', { name: 'Events' })).toHaveAttribute('aria-current', 'page')
    expect(within(nav).getByRole('link', { name: 'Registrations' })).toHaveAttribute('href', '/admin/editions/season-4/registrations')
  })
  it('keeps the selected event scope on registration deep links', () => {
    const url = '/admin/editions/season-4/registrations?event=clay'
    render(<MemoryRouter initialEntries={[url]}><AdminEditionNav /></MemoryRouter>)
    expect(screen.getByRole('link', { name: 'Registrations' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Registrations' })).toHaveAttribute('href', url)
    expect(screen.getByRole('link', { name: 'Company accounts' })).toHaveAttribute('href', '/admin/editions/season-4/company-accounts')
  })
  it.each(['/admin/editions/new', '/admin/editions', '/admin/registrations', '/admin/companies'])('omits edition navigation on %s', path => {
    render(<MemoryRouter initialEntries={[path]}><AdminEditionNav /></MemoryRouter>)
    expect(screen.queryByRole('navigation', { name: 'Edition administration' })).not.toBeInTheDocument()
  })
})
