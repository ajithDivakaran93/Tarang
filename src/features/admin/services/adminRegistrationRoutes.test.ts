import { describe, expect, it } from 'vitest'
import { adminRegistrationPath, legacyAdminRegistrationDestination } from './adminRegistrationRoutes'

describe('adminRegistrationPath', () => {
  it('constructs an edition-scoped URL', () => {
    expect(adminRegistrationPath('season-4')).toBe('/admin/editions/season-4/registrations')
  })
  it('encodes edition and event IDs', () => {
    expect(adminRegistrationPath('festival 4', 'clay & art')).toBe('/admin/editions/festival%204/registrations?event=clay%20%26%20art')
  })
  it('drops an event without an edition rather than loading unscoped records', () => {
    expect(legacyAdminRegistrationDestination('?event=clay')).toBe('/admin/editions')
  })
})
