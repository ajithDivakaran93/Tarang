import type { EditionInput, EditionUpdateInput } from '../types/edition'

export type EditionValidationErrors = Partial<Record<
  'name' | 'code' | 'seasonLabel' | 'startDate' | 'endDate' | 'registrationOpenAt' | 'registrationCloseAt' | 'brandingTitle' | 'brandingSubtitle' | 'brandingLogoUrl',
  string
>>

const CODE_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

function isHttpUrl(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

export function normalizeEditionCode(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, '-')
}

export function validateEditionInput(input: EditionInput | (EditionUpdateInput & { code?: string })) {
  const errors: EditionValidationErrors = {}
  const name = input.name.trim()

  if (!name) errors.name = 'Edition name is required.'
  else if (name.length > 120) errors.name = 'Edition name must be 120 characters or fewer.'

  if ('code' in input && input.code !== undefined) {
    const code = normalizeEditionCode(input.code)
    if (!code) errors.code = 'Edition code is required.'
    else if (code.length > 50) errors.code = 'Edition code must be 50 characters or fewer.'
    else if (!CODE_PATTERN.test(code)) errors.code = 'Use lowercase letters, numbers and single hyphens only.'
  }

  if (input.seasonLabel.trim().length > 80) errors.seasonLabel = 'Season label must be 80 characters or fewer.'

  const dates = [
    ['startDate', input.startDate],
    ['endDate', input.endDate],
    ['registrationOpenAt', input.registrationOpenAt],
    ['registrationCloseAt', input.registrationCloseAt],
  ] as const
  for (const [field, date] of dates) {
    if (date && Number.isNaN(date.getTime())) errors[field] = 'Enter a valid date and time.'
  }

  if (input.startDate && input.endDate && !errors.startDate && !errors.endDate && input.startDate > input.endDate) {
    errors.endDate = 'Festival end must be after its start.'
  }
  if (input.registrationOpenAt && input.registrationCloseAt && !errors.registrationOpenAt && !errors.registrationCloseAt && input.registrationOpenAt > input.registrationCloseAt) {
    errors.registrationCloseAt = 'Registration close must be after registration opens.'
  }

  if (input.branding.title.trim().length > 120) errors.brandingTitle = 'Branding title must be 120 characters or fewer.'
  if (input.branding.subtitle.trim().length > 180) errors.brandingSubtitle = 'Branding subtitle must be 180 characters or fewer.'
  const logoUrl = input.branding.logoUrl.trim()
  if (logoUrl.length > 500) errors.brandingLogoUrl = 'Logo URL must be 500 characters or fewer.'
  else if (logoUrl && !isHttpUrl(logoUrl)) errors.brandingLogoUrl = 'Enter a valid HTTP or HTTPS URL.'

  return errors
}

export function hasEditionValidationErrors(errors: EditionValidationErrors) {
  return Object.keys(errors).length > 0
}
