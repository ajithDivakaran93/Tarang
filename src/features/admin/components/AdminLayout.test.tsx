import { render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { AdminLayout } from './AdminLayout'
import { LegacyAdminRegistrationsRedirect } from './LegacyAdminRegistrationsRedirect'

vi.mock('@/features/auth/hooks/useAuth', () => ({ useAuth: () => ({ logout: vi.fn() }) }))
vi.mock('@/features/editions/services/editionServiceInstance', () => ({
  editionService: { getById: vi.fn().mockResolvedValue(null) },
}))

function RouteLocation() {
  const { pathname, search } = useLocation()
  return <output aria-label="Current destination">{pathname + search}</output>
}

function renderAt(path: string) {
  render(<MemoryRouter initialEntries={[path]}><Routes>
    <Route path="/admin" element={<AdminLayout />}>
      <Route path="editions" element={<RouteLocation />} />
      <Route path="editions/:editionId/registrations" element={<RouteLocation />} />
      <Route path="registrations" element={<LegacyAdminRegistrationsRedirect />} />
    </Route>
  </Routes></MemoryRouter>)
}

describe('Edition-scoped admin navigation', () => {
  it('lists exactly three primary destinations and no registration menu', () => {
    renderAt('/admin/editions')
    const nav = screen.getByRole('navigation', { name: 'Admin navigation' })
    expect(within(nav).getAllByRole('link').map(link => link.textContent)).toEqual(['Overview', 'Editions', 'Companies'])
    expect(within(nav).queryByRole('link', { name: 'Registrations' })).not.toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Edition administration' })).not.toBeInTheDocument()
  })

  it('preserves legacy edition and event scope and highlights Editions', async () => {
    renderAt('/admin/registrations?edition=season-4&event=clay')
    expect(await screen.findByText('/admin/editions/season-4/registrations?event=clay')).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Admin navigation' })
    expect(within(nav).getByRole('link', { name: 'Editions' })).toHaveAttribute('aria-current', 'page')
    const edition = screen.getByRole('navigation', { name: 'Edition administration' })
    expect(within(edition).getByRole('link', { name: 'Registrations' })).toHaveAttribute('aria-current', 'page')
  })

  it('redirects an unscoped legacy URL to the edition list', async () => {
    renderAt('/admin/registrations')
    expect(await screen.findByText('/admin/editions')).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Edition administration' })).not.toBeInTheDocument()
  })
})
