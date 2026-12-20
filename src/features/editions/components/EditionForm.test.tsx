import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_EDITION_FEATURE_FLAGS, type Edition } from '../types/edition'
import { EditionForm } from './EditionForm'

const edition: Edition = {
  id: 'edition', name: 'Festival', code: 'festival', seasonLabel: null, status: 'CONFIGURATION',
  startDate: null, endDate: null, registrationOpenAt: null, registrationCloseAt: null,
  isPublic: false, isFeatured: false, isTest: true, branding: {title: null, subtitle: null, logoUrl: null},
  featureFlags: {...DEFAULT_EDITION_FEATURE_FLAGS}, createdAt: new Date(), updatedAt: new Date(),
}
describe('compact edition settings', () => {
  it('keeps settings accessible and shows unsaved changes', () => {
    const save = vi.fn().mockResolvedValue(undefined)
    render(<EditionForm edition={edition} errors={{}} isSaving={false} onSubmit={save}/>)
    expect(screen.getByRole('button', {name: 'Save changes'})).toBeDisabled()
    expect(screen.getByLabelText('Edition code')).toHaveAttribute('readonly')
    fireEvent.click(screen.getByRole('button', {name: 'Feature flags'}))
    const toggle = screen.getByRole('switch', {name: 'Company portal'})
    fireEvent.click(toggle)
    fireEvent.click(screen.getByRole('button', {name: 'Feature flags'}))
    expect(screen.getByText('Unsaved changes')).toBeVisible()
    fireEvent.click(screen.getByRole('button', {name: 'Save changes'}))
    expect(save).toHaveBeenCalledWith(expect.objectContaining({featureFlags: expect.objectContaining({companyPortal: true})}))
  })
  it('opens sections containing validation errors', () => {
    render(<EditionForm edition={edition} errors={{registrationCloseAt: 'Check date'}} isSaving={false} onSubmit={vi.fn()}/>)
    expect(screen.getByRole('button', {name: 'Schedule'})).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Check date')).toBeVisible()
  })
})
