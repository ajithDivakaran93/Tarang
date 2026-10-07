import type { CompanyInput } from '../types/company'

export type CompanyValidationErrors = Partial<Record<'name' | 'shortName' | 'website', string>>

export function normalizeCompanyName(name: string) {
  return name.trim().toLowerCase().replace(/\s+/g, ' ')
}

function isHttpUrl(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

export function validateCompanyInput(input: CompanyInput) {
  const errors: CompanyValidationErrors = {}
  const name = input.name.trim()
  const shortName = input.shortName.trim()
  const website = input.website.trim()

  if (!name) errors.name = 'Company name is required.'
  else if (name.length > 120) errors.name = 'Company name must be 120 characters or fewer.'
  if (shortName.length > 40) errors.shortName = 'Short name must be 40 characters or fewer.'
  if (website.length > 300) errors.website = 'Website must be 300 characters or fewer.'
  else if (website && !isHttpUrl(website)) errors.website = 'Enter a valid HTTP or HTTPS URL.'

  return errors
}

export function hasCompanyValidationErrors(errors: CompanyValidationErrors) {
  return Object.keys(errors).length > 0
}
